import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { evaluateLegacyReleases } from './modules/legacy/legacy-release.service.js';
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
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (!server) return;
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe('legacy accidental dispute reporting', () => {
  it('records a mistake without resuming the held case or creating grants', async () => {
    const world = await setup();
    await reachHelpers(world);
    const requestId = await requestIdFor(world.familyId, world.other.user.id);
    const beforeDispute = await ok<{ requestId: string | null; disputeRequestId: string | null }>(world.other, '/api/v1/legacy-release-rules/verification');
    assert.equal(beforeDispute.disputeRequestId ?? beforeDispute.requestId, requestId);
    await ok(world.other, `/api/v1/legacy-release-rules/verification/requests/${requestId}`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'DISPUTE', password }),
    });
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    const disputed = await prisma.legacyVerificationRequest.findUnique({ where: { id: requestId } });
    assert.equal(disputed?.status, 'DISPUTED');
    const helperStatus = await ok<{ ownDisputedRequestId: string | null; disputeCorrection: unknown }>(world.other, '/api/v1/legacy-release-rules/verification');
    assert.equal(helperStatus.ownDisputedRequestId, requestId);
    assert.equal(helperStatus.disputeCorrection, null);
    assert.equal(JSON.stringify(helperStatus).includes('Term insurance'), false);
    const otherStatus = await ok<{ ownDisputedRequestId: string | null }>(world.parul, '/api/v1/legacy-release-rules/verification');
    assert.equal(otherStatus.ownDisputedRequestId, null);
    const duplicate = await call(world.other, `/api/v1/legacy-release-rules/verification/requests/${requestId}`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'DISPUTE', password }),
    });
    assert.equal(duplicate.status, 409);

    const reported = await ok<{ id: string; status: string; caseState: string; caseResumed: boolean; grantsCreated: boolean }>(
      world.other,
      `/api/v1/legacy-release-rules/verification/requests/${requestId}/mistake`,
      { method: 'POST', body: JSON.stringify({ password }) },
    );
    assert.equal(reported.status, 'MISTAKE_REPORTED');
    assert.equal(reported.caseState, 'ON_HOLD');
    assert.equal(reported.caseResumed, false);
    assert.equal(reported.grantsCreated, false);
    assert.equal(JSON.stringify(reported).includes('Term insurance'), false);

    const again = await ok<{ id: string }>(world.other, `/api/v1/legacy-release-rules/verification/requests/${requestId}/mistake`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    assert.equal(again.id, reported.id);
    assert.equal(await prisma.legacyDisputeCorrection.count({ where: { requestId } }), 1);

    const otherHelper = await call(world.parul, `/api/v1/legacy-release-rules/verification/requests/${requestId}/mistake`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    assert.equal(otherHelper.status, 404);
    const outsider = await call(world.stranger, `/api/v1/legacy-release-rules/verification/requests/${requestId}/mistake`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    assert.equal(outsider.status === 403 || outsider.status === 404, true);

    const review = await call(world.owner, `/api/v1/legacy-release-rules/verification/corrections/${reported.id}/review`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    assert.equal(review.status, 403);
    const helperReview = await call(world.parul, `/api/v1/legacy-release-rules/verification/corrections/${reported.id}/review`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    assert.equal(helperReview.status, 403);

    const stillDisputed = await prisma.legacyVerificationRequest.findUnique({ where: { id: requestId } });
    assert.equal(stillDisputed?.status, 'DISPUTED');
    assert.equal(stillDisputed?.respondedAt?.toISOString(), disputed?.respondedAt?.toISOString());
    const afterReport = await ok<{ disputeCorrection: { status: string } | null }>(world.other, '/api/v1/legacy-release-rules/verification');
    assert.equal(afterReport.disputeCorrection?.status, 'MISTAKE_REPORTED');
    assert.equal(JSON.stringify(afterReport).includes('Term insurance'), false);
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await sees(world.parul, world.documentId), false);

    const events = await prisma.legacyReleaseEvent.findMany({ where: { familyId: world.familyId } });
    assert.equal(events.some((event) => event.eventType === 'DISPUTE_MISTAKE_REPORTED'), true);
    assert.equal(events.some((event) => event.eventType === 'DISPUTE_REVIEW_REJECTED'), true);
    assert.equal(events.some((event) => /password|token|Term insurance/i.test(event.message)), false);
    assert.equal(await prisma.legacyVerificationCase.count({ where: { familyId: world.familyId } }), 1);
  });

  it('requires a new verification after the owner cancels a held dispute', async () => {
    const world = await setup();
    await reachHelpers(world);
    const requestId = await requestIdFor(world.familyId, world.other.user.id);
    await ok(world.other, `/api/v1/legacy-release-rules/verification/requests/${requestId}`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'DISPUTE', password }),
    });
    await ok(world.other, `/api/v1/legacy-release-rules/verification/requests/${requestId}/mistake`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    await ok(world.owner, '/api/v1/legacy-release-rules/verification/check-in', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    assert.equal((await latest(world.familyId))?.state, 'CANCELLED');
    assert.equal(await grantCount(world.familyId), 0);

    const rule = await prisma.legacyReleaseRule.findFirst({ where: { familyId: world.familyId, ownerUserId: world.owner.user.id } });
    assert.ok(rule);
    const missed = new Date(rule.lastOwnerCheckInAt.getTime() + 10 * day + 60_000);
    await evaluateLegacyReleases(missed, { enabled: true, familyId: world.familyId });
    const next = await latest(world.familyId);
    assert.equal(next?.state, 'GRACE_PERIOD');
    assert.notEqual(next?.id, (await prisma.legacyVerificationCase.findFirst({ where: { familyId: world.familyId, state: 'CANCELLED' } }))?.id);
    const oldApprovals = await prisma.legacyVerificationRequest.count({
      where: { caseId: next?.id, status: 'APPROVED' },
    });
    assert.equal(oldApprovals, 0);
    const oldContacts = await prisma.legacyNotificationAttempt.count({
      where: { caseId: next?.id, purpose: 'GRACE_OWNER', status: 'DELIVERED' },
    });
    assert.equal(oldContacts, 0);
    await evaluateLegacyReleases(new Date(missed.getTime() + 72 * 60 * 60 * 1000 + 60_000), { enabled: true, familyId: world.familyId });
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    assert.equal(await grantCount(world.familyId), 0);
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
  const owner = await register('Correction Owner');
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
  const afterGrace = new Date(Date.now() - 60_000);
  const missed = new Date(afterGrace.getTime() - 72 * 60 * 60 * 1000 - 60_000);
  const start = new Date(missed.getTime() - 10 * day - 60_000);
  await prisma.legacyReleaseRule.updateMany({ where: { familyId: family.id, ownerUserId: owner.user.id }, data: { lastOwnerCheckInAt: start } });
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

async function requestIdFor(familyId: string, userId: string): Promise<string> {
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

async function sees(auth: Auth, id: string): Promise<boolean> {
  const listed = await ok<{ id: string }[]>(auth, '/api/v1/documents');
  return listed.some((document) => document.id === id);
}

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }) });
}

function nextPhone(): string {
  phones += 1;
  return `4${String(Date.now()).slice(-8)}${phones % 10}`;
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
