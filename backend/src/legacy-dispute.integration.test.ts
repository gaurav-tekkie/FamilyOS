import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { confirmOwnerCheckIn, evaluateLegacyReleases, respondToRequest } from './modules/legacy/legacy-release.service.js';
import { activateLegacyPlan } from './test/legacy-activate.js';
import { applyTestMigrations } from './test/migrate.js';
import { simulateConfirmedOwnerContact } from './test/owner-contact.js';

const password = 'password1';
const day = 24 * 60 * 60 * 1000;
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string } };
type Member = { id: string; userId: string | null };

before(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl?.endsWith('/familyos_test')) throw new Error('Refusing to test against a non-test database');
  applyTestMigrations();
  const constrained = new pg.Client({ connectionString: databaseUrl });
  await constrained.connect();
  await constrained.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_family_memberships_one_owner ON family_memberships (family_id) WHERE role = 'OWNER'`);
  await constrained.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_legacy_verification_one_open_case ON legacy_verification_cases (rule_id) WHERE state IN ('GRACE_PERIOD', 'AWAITING_HELPER_APPROVAL', 'FINAL_NOTICE', 'ON_HOLD')`);
  await constrained.end();
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (!server) return;
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe('legacy notices and disputes', () => {
  it('records an owner notice when a check-in is missed and does not notify a recipient early', async () => {
    const world = await setup();
    const before = await notices(world.parul.user.id, world.familyId);
    await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
    const owner = await notices(world.owner.user.id, world.familyId);
    const legacy = owner.filter((notice) => notice.title === 'Legacy plan');
    assert.equal(legacy.some((notice) => notice.message === 'Your Legacy plan needs a check-in. Nothing has been shared.'), true);
    assert.equal(legacy.some((notice) => notice.message.includes('Term insurance')), false);
    assert.equal((await notices(world.parul.user.id, world.familyId)).length, before.length);
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal((await latest(world.familyId))?.state, 'GRACE_PERIOD');
    const attempts = await prisma.legacyNotificationAttempt.findMany({ where: { case: { familyId: world.familyId }, purpose: 'GRACE_OWNER' } });
    assert.equal(attempts.length, 1);
    assert.equal(attempts[0]?.status, 'UNCONFIRMED');
    assert.equal(attempts[0]?.channel, 'IN_APP');
    await evaluateLegacyReleases(new Date(world.missed.getTime() + 60_000), { enabled: true, familyId: world.familyId });
    const again = await notices(world.owner.user.id, world.familyId);
    assert.equal(again.filter((notice) => notice.message === 'Your Legacy plan needs a check-in. Nothing has been shared.').length, 1);
  });

  it('holds release when one helper disputes and lets the owner cancel', async () => {
    const world = await setup();
    await reachHelpers(world);
    const helperNotices = await notices(world.parul.user.id, world.familyId);
    assert.equal(helperNotices.some((notice) => notice.message === 'Please sign in and confirm a Legacy check-in. No documents are included in this message.'), true);
    await respond(world, world.parul.user.id, 'APPROVE', world.afterGrace);
    await respond(world, world.other.user.id, 'DISPUTE', world.afterGrace);
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    const disputeId = await requestId(world.familyId, world.other.user.id);
    await assert.rejects(() => respondToRequest(world.familyId, world.other.user.id, disputeId, 'DISPUTE', password, world.afterGrace), (error: unknown) => error instanceof Error && /already answered|no longer open/i.test(error.message));
    const strangerId = await requestId(world.familyId, world.parul.user.id);
    assert.equal((await call(world.stranger, `/api/v1/legacy-release-rules/verification/requests/${strangerId}`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'DISPUTE', password }),
    })).status, 404);
    await assert.rejects(() => respondToRequest(world.familyId, world.parul.user.id, strangerId, 'APPROVE', password, world.afterGrace), (error: unknown) => error instanceof Error && /no longer open/i.test(error.message));
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    await evaluateLegacyReleases(new Date(world.afterFinal.getTime() + day), { enabled: true, familyId: world.familyId });
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await sees(world.parul, world.documentId), false);
    await confirmOwnerCheckIn(world.familyId, world.owner.user.id, password, world.afterFinal);
    assert.equal((await latest(world.familyId))?.state, 'CANCELLED');
    const helperCancel = await notices(world.other.user.id, world.familyId);
    assert.equal(helperCancel.some((notice) => notice.message === 'The Legacy verification request was cancelled. Nothing was shared.'), true);
    await evaluateLegacyReleases(new Date(world.afterFinal.getTime() + 2 * day), { enabled: true, familyId: world.familyId });
    assert.equal(await grantCount(world.familyId), 0);
  });

  it('blocks release when a third helper disputes after the required approvals are already in', async () => {
    const world = await setup();
    const thirdPhone = nextPhone();
    const thirdProfile = await ok<Member>(world.owner, '/api/v1/families/members', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Third Helper', relationship: 'SIBLING', mobile: thirdPhone }),
    });
    const third = await register('Third Helper', thirdPhone);
    await ok(world.owner, `/api/v1/families/members/${thirdProfile.id}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: true, accessLevel: 0 }) });
    await reachHelpers(world);
    await respond(world, world.parul.user.id, 'APPROVE', world.afterGrace);
    await respond(world, world.other.user.id, 'APPROVE', world.afterGrace);
    await respond(world, third.user.id, 'DISPUTE', world.afterGrace);
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await sees(world.parul, world.documentId), false);
  });

  it('accepts a dispute during the final window and refuses an expired request', async () => {
    const world = await setup();
    await reachHelpers(world);
    await respond(world, world.parul.user.id, 'APPROVE', world.afterGrace);
    await respond(world, world.other.user.id, 'APPROVE', world.afterGrace);
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    assert.equal((await latest(world.familyId))?.state, 'FINAL_NOTICE');
    const ownerFinal = await notices(world.owner.user.id, world.familyId);
    assert.equal(ownerFinal.some((notice) => notice.message.includes('next two days') && !notice.message.includes('Term insurance')), true);
    await respond(world, world.parul.user.id, 'DISPUTE', world.afterGrace);
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    assert.equal(await grantCount(world.familyId), 0);
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    await evaluateLegacyReleases(new Date(world.afterFinal.getTime() + day), { enabled: true, familyId: world.familyId });
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await sees(world.parul, world.documentId), false);
    const cases = await prisma.legacyVerificationCase.count({ where: { familyId: world.familyId } });
    assert.equal(cases, 1);

    const expired = await setup();
    await reachHelpers(expired);
    const expiredId = await requestId(expired.familyId, expired.parul.user.id);
    await prisma.legacyVerificationRequest.update({ where: { id: expiredId }, data: { expiresAt: new Date(expired.afterGrace.getTime() - day) } });
    await assert.rejects(() => respondToRequest(expired.familyId, expired.parul.user.id, expiredId, 'DISPUTE', password, expired.afterGrace), (error: unknown) => error instanceof Error && /expired/i.test(error.message));
    assert.equal((await latest(expired.familyId))?.state, 'AWAITING_HELPER_APPROVAL');
    assert.equal(await grantCount(expired.familyId), 0);
  });

  it('holds the case when owner contact is not confirmed and does not resume after a late confirmation', async () => {
    const world = await setup();
    await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    const held = await latest(world.familyId);
    assert.equal(held?.state, 'ON_HOLD');
    assert.equal(held?.holdReason, 'Owner contact could not be confirmed');
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await prisma.legacyVerificationRequest.count({ where: { case: { familyId: world.familyId } } }), 0);
    const helperNotices = await notices(world.parul.user.id, world.familyId);
    assert.equal(helperNotices.some((notice) => notice.message.includes('confirm a Legacy check-in')), false);
    const graceAttempts = await prisma.legacyNotificationAttempt.findMany({
      where: { caseId: held?.id, purpose: 'GRACE_OWNER' },
      orderBy: { attemptNumber: 'asc' },
    });
    assert.equal(graceAttempts.length, 2);
    assert.equal(graceAttempts[0]?.status, 'UNCONFIRMED');
    assert.equal(graceAttempts[1]?.status, 'FAILED');
    assert.equal(graceAttempts[1]?.failureReason, 'No verified channel confirmed delivery');
    await prisma.legacyNotificationAttempt.update({ where: { id: graceAttempts[0]?.id }, data: { status: 'DELIVERED' } });
    await evaluateLegacyReleases(new Date(world.afterGrace.getTime() + day), { enabled: true, familyId: world.familyId });
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    assert.equal(await grantCount(world.familyId), 0);
    const failedAgain = await prisma.legacyNotificationAttempt.count({ where: { caseId: held?.id, purpose: 'GRACE_OWNER', status: 'FAILED' } });
    assert.equal(failedAgain, 1);
  });

  it('does not release when the final owner notice has no confirmed delivery', async () => {
    const world = await setup();
    await reachHelpers(world);
    await respond(world, world.parul.user.id, 'APPROVE', world.afterGrace);
    await respond(world, world.other.user.id, 'APPROVE', world.afterGrace);
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    assert.equal((await latest(world.familyId))?.state, 'FINAL_NOTICE');
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    const held = await latest(world.familyId);
    assert.equal(held?.state, 'ON_HOLD');
    assert.equal(held?.holdReason, 'Owner contact could not be confirmed');
    assert.equal(await grantCount(world.familyId), 0);
    await evaluateLegacyReleases(new Date(world.afterFinal.getTime() + day), { enabled: true, familyId: world.familyId });
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await sees(world.parul, world.documentId), false);
  });

  it('keeps a dispute and a release from granting access together', async () => {
    const world = await setup();
    await reachHelpers(world);
    await respond(world, world.parul.user.id, 'APPROVE', world.afterGrace);
    await respond(world, world.other.user.id, 'APPROVE', world.afterGrace);
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    await simulateConfirmedOwnerContact(world.familyId, 'FINAL_OWNER');
    let disputeError: unknown = null;
    await Promise.all([
      respondToRequest(world.familyId, world.parul.user.id, await requestId(world.familyId, world.parul.user.id), 'DISPUTE', password, world.afterFinal).catch((error: unknown) => {
        disputeError = error;
      }),
      evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId }),
    ]);
    const current = await latest(world.familyId);
    const grants = await grantCount(world.familyId);
    if (current?.state === 'ON_HOLD') {
      assert.equal(grants, 0);
      assert.equal(disputeError, null);
      assert.equal(await sees(world.parul, world.documentId), false);
    } else {
      assert.equal(current?.state, 'RELEASED');
      assert.ok(disputeError instanceof Error && /already completed/i.test(disputeError.message));
      assert.ok(grants > 0);
    }
    await evaluateLegacyReleases(new Date(world.afterFinal.getTime() + day), { enabled: true, familyId: world.familyId });
    assert.equal(await grantCount(world.familyId), grants);
  });
});

type World = {
  owner: Auth;
  parul: Auth;
  other: Auth;
  stranger: Auth;
  familyId: string;
  documentId: string;
  missed: Date;
  afterGrace: Date;
  afterFinal: Date;
};

async function setup(): Promise<World> {
  const owner = await register('Dispute Owner');
  const parulPhone = nextPhone();
  const otherPhone = nextPhone();
  const strangerPhone = nextPhone();
  const parulProfile = await ok<Member>(owner, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName: 'Parul Helper', relationship: 'SPOUSE', mobile: parulPhone }) });
  const otherProfile = await ok<Member>(owner, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName: 'Other Helper', relationship: 'SIBLING', mobile: otherPhone }) });
  await ok<Member>(owner, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName: 'Other Relative', relationship: 'PARENT', mobile: strangerPhone }) });
  const parul = await register('Parul Helper', parulPhone);
  const other = await register('Other Helper', otherPhone);
  const stranger = await register('Other Relative', strangerPhone);
  await ok(owner, `/api/v1/families/members/${parulProfile.id}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: true, accessLevel: 0 }) });
  await ok(owner, `/api/v1/families/members/${otherProfile.id}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: true, accessLevel: 0 }) });
  const family = await ok<{ id: string }>(owner, '/api/v1/families/current');
  const document = await ok<{ id: string }>(owner, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName: 'Term insurance.pdf', documentType: 'INSURANCE', visibility: 'PRIVATE', storageUrl: 'https://files.example/term.pdf' }),
  });
  await ok(owner, '/api/v1/legacy-release-rules/verification/recipients', {
    method: 'PUT',
    body: JSON.stringify({ subjectType: 'DOCUMENT', subjectId: document.id, memberIds: [parulProfile.id], password }),
  });
  await ok(owner, '/api/v1/legacy-release-rules', {
    method: 'POST',
    body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: true, status: 'ACTIVE' }),
  });
  await activateLegacyPlan(base, owner, password);
  const start = new Date('2026-03-01T00:00:00.000Z');
  await prisma.legacyReleaseRule.updateMany({ where: { familyId: family.id, ownerUserId: owner.user.id }, data: { lastOwnerCheckInAt: start } });
  const missed = new Date(start.getTime() + 10 * day + 60_000);
  const afterGrace = new Date(missed.getTime() + 72 * 60 * 60 * 1000 + 60_000);
  return {
    owner, parul, other, stranger, familyId: family.id, documentId: document.id, missed, afterGrace,
    afterFinal: new Date(afterGrace.getTime() + 48 * 60 * 60 * 1000 + 60_000),
  };
}

async function reachHelpers(world: World): Promise<void> {
  await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
  await simulateConfirmedOwnerContact(world.familyId, 'GRACE_OWNER');
  await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
  assert.equal((await latest(world.familyId))?.state, 'AWAITING_HELPER_APPROVAL');
}

async function respond(world: World, userId: string, decision: 'APPROVE' | 'DISPUTE', now: Date): Promise<void> {
  await respondToRequest(world.familyId, userId, await requestId(world.familyId, userId), decision, password, now);
}

async function requestId(familyId: string, userId: string): Promise<string> {
  const request = await prisma.legacyVerificationRequest.findFirst({ where: { helperUserId: userId, case: { familyId } }, orderBy: { createdAt: 'desc' } });
  assert.ok(request);
  return request.id;
}

async function latest(familyId: string) {
  return prisma.legacyVerificationCase.findFirst({ where: { familyId }, orderBy: { createdAt: 'desc' } });
}

async function grantCount(familyId: string): Promise<number> {
  return prisma.legacyReleaseGrant.count({ where: { familyId, revokedAt: null } });
}

async function notices(userId: string, familyId: string): Promise<{ title: string; message: string }[]> {
  return prisma.notification.findMany({ where: { userId, familyId, isDeleted: false }, select: { title: true, message: true } });
}

async function sees(auth: Auth, id: string): Promise<boolean> {
  const listed = await ok<{ id: string }[]>(auth, '/api/v1/documents');
  return listed.some((document) => document.id === id);
}

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }) });
}

function nextPhone(): string {
  phones += 1;
  return `5${String(Date.now()).slice(-8)}${phones % 10}`;
}

async function ok<T>(auth: Auth | null, path: string, init?: RequestInit): Promise<T> {
  const response = await call(auth, path, init);
  assert.equal(response.status < 300, true, `${init?.method ?? 'GET'} ${path} -> ${response.status} ${JSON.stringify(response.body)}`);
  return response.body as T;
}

async function call(auth: Auth | null, path: string, init: RequestInit = {}): Promise<{ status: number; body: unknown }> {
  const headers = new Headers(init.headers);
  if (auth) headers.set('authorization', `Bearer ${auth.accessToken}`);
  if (init.body) headers.set('content-type', 'application/json');
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) as unknown : null };
}
