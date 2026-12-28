import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { householdTransitionFailpoint } from './modules/families/household-transition.js';
import { evaluateLegacyReleases, legacyAutomationEnabled } from './modules/legacy/legacy-release.service.js';
import { activateLegacyPlan } from './test/legacy-activate.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
const day = 24 * 60 * 60 * 1000;
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string } };
type Member = { id: string; userId: string | null };
type Family = { id: string };
type Rule = { id: string; status: string; inactivityDays?: number | null };
type Setup = { confirmedAt: string | null; ruleStatus?: string | null };
type Note = { id: string; instructionText: string | null; isReleased?: boolean };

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
  householdTransitionFailpoint.stage = null;
  if (!server) return;
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe('household transition and paused plan activation', () => {
  it('completes leave and removal without leaving an active source plan', async () => {
    const leaveWorld = await household('Leave');
    await savePlan(leaveWorld);
    await ok(leaveWorld.author, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    await assertCompletedHandoff(leaveWorld);

    const removeWorld = await household('Remove');
    await savePlan(removeWorld);
    assert.equal((await call(removeWorld.owner, `/api/v1/families/members/${removeWorld.authorProfileId}`, { method: 'DELETE' })).status, 204);
    await assertCompletedHandoff(removeWorld);
  });

  it('rolls back a failed transition and succeeds on retry', async () => {
    for (const stage of ['records', 'freeze', 'membership'] as const) {
      const world = await household(`Fail ${stage}`);
      await savePlan(world);
      householdTransitionFailpoint.stage = stage;
      const failed = await call(world.author, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
      assert.equal(failed.status, 500);
      assert.equal((await ok<Family>(world.author, '/api/v1/families/current')).id, world.familyId);
      const source = await prisma.legacyReleaseRule.findFirst({ where: { familyId: world.familyId, ownerUserId: world.author.user.id } });
      assert.equal(source?.status, 'ACTIVE');
      assert.equal((await call(world.author, `/api/v1/documents/${world.documentId}`)).status, 200);
      assert.equal(await prisma.familyMembership.count({ where: { userId: world.author.user.id } }), 1);
      await ok(world.author, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
      await assertCompletedHandoff(world);
      const personal = await ok<Family>(world.author, '/api/v1/families/current');
      assert.equal(await prisma.legacyReleaseRule.count({ where: { familyId: personal.id, ownerUserId: world.author.user.id } }), 1);
    }
  });

  it('reuses an existing personal household and does not duplicate the personal plan', async () => {
    const world = await household('Reuse');
    await savePlan(world);
    await ok(world.author, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const personal = await ok<Family>(world.author, '/api/v1/families/current');
    const invite = await ok<{ joinUrl: string }>(world.owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) });
    await ok(world.author, '/api/v1/families/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token: invite.joinUrl.split('/').pop(), choice: 'restore' }),
    });
    const source = await prisma.legacyReleaseRule.findFirst({ where: { familyId: world.familyId, ownerUserId: world.author.user.id } });
    assert.equal(source?.status, 'DISABLED');
    await ok(world.author, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    assert.equal((await ok<Family>(world.author, '/api/v1/families/current')).id, personal.id);
    assert.equal(await prisma.legacyReleaseRule.count({ where: { familyId: personal.id, ownerUserId: world.author.user.id } }), 1);
  });

  it('keeps a paused plan inactive after save and confirm', async () => {
    const world = await household('Paused');
    await savePlan(world, 'PAUSED');
    await ok(world.author, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
    const setup = await ok<Setup>(world.author, '/api/v1/legacy-release-rules/setup');
    assert.ok(setup.confirmedAt);
    assert.equal(setup.ruleStatus, 'PAUSED');
    const start = new Date('2026-06-01T00:00:00.000Z');
    await prisma.legacyReleaseRule.updateMany({
      where: { familyId: world.familyId, ownerUserId: world.author.user.id },
      data: { lastOwnerCheckInAt: start },
    });
    await evaluateLegacyReleases(new Date(start.getTime() + 11 * day), { enabled: true, familyId: world.familyId });
    assert.equal(await prisma.legacyVerificationCase.count({ where: { familyId: world.familyId, rule: { ownerUserId: world.author.user.id } } }), 0);
    const note = await prisma.confidentialInstruction.findUnique({ where: { id: world.noteId } });
    assert.equal(note?.isReleased, false);
    assert.equal(legacyAutomationEnabled(), false);
  });

  it('rejects incomplete, invalid-helper, and disputed activation, then activates a valid plan', async () => {
    const world = await household('Activate');
    await ok(world.author, '/api/v1/legacy-release-rules', {
      method: 'POST',
      body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: false, status: 'PAUSED' }),
    });
    await ok(world.author, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
    assert.equal((await call(world.author, '/api/v1/legacy-release-rules/setup/activate', {
      method: 'POST',
      body: JSON.stringify({ password }),
    })).status, 409);

    await savePlan(world, 'PAUSED');
    await prisma.familyMember.update({ where: { id: world.helperProfileId }, data: { isDeleted: true } });
    assert.equal((await call(world.author, '/api/v1/legacy-release-rules/setup/activate', {
      method: 'POST',
      body: JSON.stringify({ password }),
    })).status, 409);
    await prisma.familyMember.update({ where: { id: world.helperProfileId }, data: { isDeleted: false } });

    const rule = await prisma.legacyReleaseRule.findFirst({ where: { familyId: world.familyId, ownerUserId: world.author.user.id } });
    assert.ok(rule);
    await prisma.legacyVerificationCase.create({
      data: {
        familyId: world.familyId,
        ruleId: rule.id,
        state: 'ON_HOLD',
        checkInSnapshot: new Date(),
        overdueAt: new Date(),
        graceEndsAt: new Date(),
        requiredApprovals: 2,
        holdReason: 'A helper disputed this check',
      },
    });
    assert.equal((await call(world.author, '/api/v1/legacy-release-rules/setup/activate', {
      method: 'POST',
      body: JSON.stringify({ password }),
    })).status, 409);
    await prisma.legacyVerificationCase.updateMany({
      where: { ruleId: rule.id, state: 'ON_HOLD' },
      data: { state: 'CANCELLED', cancelledAt: new Date() },
    });

    assert.equal((await call(world.author, '/api/v1/legacy-release-rules/setup/activate', {
      method: 'POST',
      body: JSON.stringify({ password: 'wrong-password' }),
    })).status, 401);
    const activated = await ok<Setup>(world.author, '/api/v1/legacy-release-rules/setup/activate', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    assert.equal(activated.ruleStatus, 'ACTIVE');
    const audit = await prisma.familyAuditEvent.findFirst({
      where: { familyId: world.familyId, actorUserId: world.author.user.id, eventType: 'LegacyPlanActivated' },
    });
    assert.ok(audit);
    const note = await ok<Note>(world.author, `/api/v1/confidential-instructions/${world.noteId}`);
    assert.equal(note.instructionText, 'Author only.');
    assert.equal((await prisma.confidentialInstruction.findUnique({ where: { id: world.noteId } }))?.isReleased, false);
  });

  it('does not reactivate release or restore grants after rejoin', async () => {
    const world = await household('Rejoin');
    await savePlan(world);
    await releasePlan(world);
    assert.equal((await call(world.owner, `/api/v1/families/members/${world.authorProfileId}`, { method: 'DELETE' })).status, 204);
    assert.equal(await prisma.legacyReleaseGrant.count({
      where: { familyId: world.familyId, revokedAt: null, case: { rule: { ownerUserId: world.author.user.id } } },
    }), 0);
    await addMember(world.owner, 'Rejoin Author', world.authorPhone);
    assert.equal((await ok<Family>(world.author, '/api/v1/families/current')).id, world.familyId);
    const source = await prisma.legacyReleaseRule.findFirst({ where: { familyId: world.familyId, ownerUserId: world.author.user.id } });
    assert.equal(source?.status, 'DISABLED');
    assert.equal(await prisma.legacyReleaseGrant.count({
      where: { familyId: world.familyId, revokedAt: null, case: { rule: { ownerUserId: world.author.user.id } } },
    }), 0);
    assert.equal((await call(world.owner, `/api/v1/documents/${world.documentId}`)).status, 404);
    assert.equal(legacyAutomationEnabled(), false);
  });

  it('does not let old create, update, or resume endpoints activate a rule', async () => {
    const world = await household('Bypass');
    const created = await ok<Rule>(world.author, '/api/v1/legacy-release-rules', {
      method: 'POST',
      body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: false, status: 'ACTIVE' }),
    });
    assert.equal(created.status, 'PAUSED');
    const putWorld = await household('PutCreate');
    const putCreated = await ok<Rule>(putWorld.author, `/api/v1/families/${putWorld.familyId}/legacy/release-rule`, {
      method: 'PUT',
      body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: false, status: 'ACTIVE' }),
    });
    assert.equal(putCreated.status, 'PAUSED');
    await ok(world.author, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
    assert.equal((await prisma.legacyReleaseRule.findUnique({ where: { id: created.id } }))?.status, 'PAUSED');
    assert.equal((await call(world.author, `/api/v1/legacy-release-rules/${created.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'ACTIVE' }),
    })).status, 409);
    assert.equal((await call(world.author, `/api/v1/families/${world.familyId}/legacy/release-rule`, {
      method: 'PUT',
      body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: false, status: 'ACTIVE' }),
    })).status, 409);
    const start = new Date('2026-08-01T00:00:00.000Z');
    await prisma.legacyReleaseRule.update({ where: { id: created.id }, data: { lastOwnerCheckInAt: start } });
    await evaluateLegacyReleases(new Date(start.getTime() + 11 * day), { enabled: true, familyId: world.familyId });
    assert.equal(await prisma.legacyVerificationCase.count({ where: { ruleId: created.id } }), 0);
    assert.equal(await prisma.legacyReleaseGrant.count({ where: { familyId: world.familyId } }), 0);

    await prisma.legacyReleaseRule.update({ where: { id: created.id }, data: { status: 'ACTIVE' } });
    const kept = await ok<Rule>(world.author, `/api/v1/legacy-release-rules/${created.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ inactivityDays: 12, status: 'ACTIVE' }),
    });
    assert.equal(kept.status, 'ACTIVE');
    assert.equal(kept.inactivityDays, 12);
  });
});

async function assertCompletedHandoff(world: World): Promise<void> {
  const personal = await ok<Family>(world.author, '/api/v1/families/current');
  assert.notEqual(personal.id, world.familyId);
  const source = await prisma.legacyReleaseRule.findFirst({ where: { familyId: world.familyId, ownerUserId: world.author.user.id } });
  assert.equal(source?.status, 'DISABLED');
  const personalRule = await prisma.legacyReleaseRule.findFirst({ where: { familyId: personal.id, ownerUserId: world.author.user.id } });
  assert.equal(personalRule?.status, 'PAUSED');
  assert.equal(await prisma.legacyReleaseGrant.count({
    where: { familyId: world.familyId, revokedAt: null, case: { rule: { ownerUserId: world.author.user.id } } },
  }), 0);
  assert.equal(await prisma.legacyPlanHelper.count({ where: { familyId: personal.id, ownerUserId: world.author.user.id } }), 0);
  assert.equal((await call(world.author, `/api/v1/documents/${world.documentId}`)).status, 200);
  assert.equal((await call(world.owner, `/api/v1/documents/${world.documentId}`)).status, 404);
}

async function household(label: string): Promise<World> {
  const owner = await register(`${label} Owner`);
  const authorPhone = nextPhone();
  const helperPhone = nextPhone();
  const authorProfile = await addMember(owner, `${label} Author`, authorPhone);
  const helperProfile = await addMember(owner, `${label} Helper`, helperPhone);
  const author = await register(`${label} Author`, authorPhone);
  await register(`${label} Helper`, helperPhone);
  const ownerProfile = (await ok<Member[]>(owner, '/api/v1/families/members')).find((member) => member.userId === owner.user.id);
  assert.ok(ownerProfile);
  const family = await ok<Family>(owner, '/api/v1/families/current');
  const document = await ok<{ id: string }>(author, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName: `${label} paper.pdf`, documentType: 'OTHER', visibility: 'PRIVATE', storageUrl: `https://files.example/${label}.pdf` }),
  });
  const note = await ok<Note>(author, '/api/v1/confidential-instructions', {
    method: 'POST',
    body: JSON.stringify({
      instructionTitle: `${label} note`,
      instructionCategory: 'FAMILY',
      instructionText: 'Author only.',
      releaseTrigger: 'INACTIVITY',
    }),
  });
  return {
    owner,
    author,
    authorPhone,
    familyId: family.id,
    authorProfileId: authorProfile.id,
    ownerProfileId: ownerProfile.id,
    helperProfileId: helperProfile.id,
    documentId: document.id,
    noteId: note.id,
  };
}

async function savePlan(world: World, status: 'ACTIVE' | 'PAUSED' = 'ACTIVE'): Promise<void> {
  await ok(world.author, '/api/v1/legacy-release-rules/setup/helpers', {
    method: 'PUT',
    body: JSON.stringify({ memberIds: [world.ownerProfileId, world.helperProfileId] }),
  });
  await ok(world.author, '/api/v1/legacy-release-rules/verification/recipients', {
    method: 'PUT',
    body: JSON.stringify({ subjectType: 'DOCUMENT', subjectId: world.documentId, memberIds: [world.ownerProfileId], password }),
  });
  await ok(world.author, '/api/v1/legacy-release-rules/verification/recipients', {
    method: 'PUT',
    body: JSON.stringify({ subjectType: 'CONFIDENTIAL', subjectId: world.noteId, memberIds: [world.ownerProfileId], password }),
  });
  const existing = await ok<Rule[]>(world.author, '/api/v1/legacy-release-rules');
  if (existing[0]) {
    await ok(world.author, `/api/v1/legacy-release-rules/${existing[0].id}`, {
      method: 'PATCH',
      body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: false, status }),
    });
  } else {
    await ok(world.author, '/api/v1/legacy-release-rules', {
      method: 'POST',
      body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: false, status }),
    });
  }
  await ok(world.author, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
  if (status === 'ACTIVE') await activateLegacyPlan(base, world.author, password);
}

async function releasePlan(world: World): Promise<void> {
  const { simulateConfirmedOwnerContact } = await import('./test/owner-contact.js');
  const { respondToRequest } = await import('./modules/legacy/legacy-release.service.js');
  const start = new Date('2026-07-01T00:00:00.000Z');
  await prisma.legacyReleaseRule.updateMany({
    where: { familyId: world.familyId, ownerUserId: world.author.user.id },
    data: { lastOwnerCheckInAt: start },
  });
  const missed = new Date(start.getTime() + 10 * day + 60_000);
  const afterGrace = new Date(missed.getTime() + 72 * 60 * 60 * 1000 + 60_000);
  const afterFinal = new Date(afterGrace.getTime() + 48 * 60 * 60 * 1000 + 60_000);
  await evaluateLegacyReleases(missed, { enabled: true, familyId: world.familyId });
  await simulateConfirmedOwnerContact(world.familyId, 'GRACE_OWNER');
  await evaluateLegacyReleases(afterGrace, { enabled: true, familyId: world.familyId });
  const ownerRequest = await prisma.legacyVerificationRequest.findFirst({ where: { helperUserId: world.owner.user.id, case: { familyId: world.familyId } }, orderBy: { createdAt: 'desc' } });
  const helperRequest = await prisma.legacyVerificationRequest.findFirst({
    where: { helperUserId: { not: world.owner.user.id }, case: { familyId: world.familyId, rule: { ownerUserId: world.author.user.id } } },
    orderBy: { createdAt: 'desc' },
  });
  assert.ok(ownerRequest && helperRequest);
  await respondToRequest(world.familyId, world.owner.user.id, ownerRequest.id, 'APPROVE', password, afterGrace);
  await respondToRequest(world.familyId, helperRequest.helperUserId, helperRequest.id, 'APPROVE', password, afterGrace);
  await evaluateLegacyReleases(afterGrace, { enabled: true, familyId: world.familyId });
  await simulateConfirmedOwnerContact(world.familyId, 'FINAL_OWNER');
  await evaluateLegacyReleases(afterFinal, { enabled: true, familyId: world.familyId });
  assert.equal(await prisma.legacyReleaseGrant.count({ where: { familyId: world.familyId, revokedAt: null } }) > 0, true);
}

type World = {
  owner: Auth;
  author: Auth;
  authorPhone: string;
  familyId: string;
  authorProfileId: string;
  ownerProfileId: string;
  helperProfileId: string;
  documentId: string;
  noteId: string;
};

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }) });
}

async function addMember(auth: Auth, fullName: string, mobile: string): Promise<Member> {
  return ok<Member>(auth, '/api/v1/families/members', {
    method: 'POST',
    body: JSON.stringify({ fullName, relationship: 'SPOUSE', mobile }),
  });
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
