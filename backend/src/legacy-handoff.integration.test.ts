import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { evaluateLegacyReleases, legacyAutomationEnabled, respondToRequest } from './modules/legacy/legacy-release.service.js';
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
type Family = { id: string };
type Rule = { id: string; familyId: string; status: string; inactivityDays: number | null };
type Setup = { confirmedAt: string | null; hasExistingPlan: boolean; selectedItems: { subjectId: string }[]; helperMemberIds: string[] };
type Note = { id: string; instructionText: string | null };
type Assessment = { coverage: { key: string; state: string }[] };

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

describe('personal Legacy handoff', () => {
  it('keeps a leaving author on a personal plan without household release state', async () => {
    const world = await household();
    await savePlan(world);
    await ok(world.spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    await assertPersonalHandoff(world);
    assert.equal(legacyAutomationEnabled(), false);
  });

  it('keeps a removed author on a personal plan without household release state', async () => {
    const world = await household();
    await savePlan(world);
    assert.equal((await call(world.owner, `/api/v1/families/members/${world.spouseProfileId}`, { method: 'DELETE' })).status, 204);
    await assertPersonalHandoff(world);
  });

  it('preserves an existing personal plan and does not copy helpers or recipients', async () => {
    const world = await household();
    await ok(world.spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    await ok(world.spouse, '/api/v1/legacy-release-rules', {
      method: 'POST',
      body: JSON.stringify({ inactivityDays: 7, requiredApprovals: 1, ownerReleaseEnabled: false, status: 'PAUSED' }),
    });
    const personal = await ok<Family>(world.spouse, '/api/v1/families/current');
    const invite = await ok<{ joinUrl: string }>(world.owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) });
    await ok(world.spouse, '/api/v1/families/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token: invite.joinUrl.split('/').pop(), choice: 'restore' }),
    });
    await savePlan(world, 30);
    await ok(world.spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const kept = await prisma.legacyReleaseRule.findFirst({ where: { familyId: personal.id, ownerUserId: world.spouse.user.id } });
    assert.equal(kept?.inactivityDays, 7);
    assert.equal(kept?.status, 'PAUSED');
    assert.equal(await prisma.legacyPlanHelper.count({ where: { familyId: personal.id, ownerUserId: world.spouse.user.id } }), 0);
    assert.equal(await prisma.legacyItemRecipient.count({ where: { familyId: personal.id, createdByUserId: world.spouse.user.id } }), 0);
  });

  it('stops open verification and keeps a dispute blocked after the author leaves', async () => {
    const world = await household();
    await savePlan(world);
    const start = new Date('2026-04-01T00:00:00.000Z');
    await prisma.legacyReleaseRule.updateMany({
      where: { familyId: world.familyId, ownerUserId: world.spouse.user.id },
      data: { lastOwnerCheckInAt: start },
    });
    const missed = new Date(start.getTime() + 10 * day + 60_000);
    const afterGrace = new Date(missed.getTime() + 72 * 60 * 60 * 1000 + 60_000);
    await evaluateLegacyReleases(missed, { enabled: true, familyId: world.familyId });
    await simulateConfirmedOwnerContact(world.familyId, 'GRACE_OWNER');
    await evaluateLegacyReleases(afterGrace, { enabled: true, familyId: world.familyId });
    const open = await prisma.legacyVerificationCase.findFirst({
      where: { familyId: world.familyId, rule: { ownerUserId: world.spouse.user.id } },
      orderBy: { createdAt: 'desc' },
    });
    assert.equal(open?.state, 'AWAITING_HELPER_APPROVAL');
    const dispute = await prisma.legacyVerificationRequest.findFirst({
      where: { helperUserId: world.helper.user.id, caseId: open?.id },
    });
    assert.ok(dispute);
    await respondToRequest(world.familyId, world.helper.user.id, dispute.id, 'DISPUTE', password, afterGrace);
    assert.equal((await prisma.legacyVerificationCase.findUnique({ where: { id: open!.id } }))?.state, 'ON_HOLD');
    await ok(world.spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const stopped = await prisma.legacyVerificationCase.findUnique({ where: { id: open!.id } });
    assert.equal(stopped?.state, 'CANCELLED');
    assert.equal((await prisma.legacyVerificationRequest.findUnique({ where: { id: dispute.id } }))?.status, 'DISPUTED');
    await evaluateLegacyReleases(new Date(afterGrace.getTime() + 10 * day), { enabled: true, familyId: world.familyId });
    assert.equal(await prisma.legacyReleaseGrant.count({ where: { familyId: world.familyId, revokedAt: null } }), 0);
    assert.equal(await prisma.legacyVerificationCase.count({
      where: { familyId: world.familyId, rule: { ownerUserId: world.spouse.user.id }, state: { in: ['GRACE_PERIOD', 'AWAITING_HELPER_APPROVAL', 'FINAL_NOTICE', 'ON_HOLD'] } },
    }), 0);
  });

  it('revokes grants from the author plan and does not restore them on rejoin', async () => {
    const world = await household();
    await savePlan(world);
    await releasePlan(world);
    assert.equal((await call(world.owner, `/api/v1/documents/${world.documentId}`)).status, 200);
    assert.equal((await call(world.owner, `/api/v1/families/members/${world.spouseProfileId}`, { method: 'DELETE' })).status, 204);
    assert.equal(await prisma.legacyReleaseGrant.count({
      where: { familyId: world.familyId, revokedAt: null, case: { rule: { ownerUserId: world.spouse.user.id } } },
    }), 0);
    assert.equal((await call(world.owner, `/api/v1/documents/${world.documentId}`)).status, 404);
    await addMember(world.owner, 'Handoff Spouse', world.spousePhone);
    assert.equal((await ok<Family>(world.spouse, '/api/v1/families/current')).id, world.familyId);
    assert.equal(await prisma.legacyReleaseGrant.count({
      where: { familyId: world.familyId, revokedAt: null, case: { rule: { ownerUserId: world.spouse.user.id } } },
    }), 0);
    const source = await prisma.legacyReleaseRule.findFirst({ where: { familyId: world.familyId, ownerUserId: world.spouse.user.id } });
    assert.equal(source?.status, 'DISABLED');
    const setup = await prisma.legacyPlanSetup.findFirst({ where: { familyId: world.familyId, ownerUserId: world.spouse.user.id } });
    assert.equal(setup?.confirmedAt, null);
    assert.equal((await call(world.owner, `/api/v1/documents/${world.documentId}`)).status, 404);
  });

  it('excludes a departed author from readiness and skips their leftover active rule', async () => {
    const world = await household();
    await savePlan(world);
    await ok(world.spouse, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
    const before = await ok<Assessment>(world.owner, '/api/v1/readiness-assessment/calculate', { method: 'POST' });
    assert.equal(before.coverage.find((item) => item.key === 'continuity')?.state, 'recorded');
    assert.equal((await call(world.owner, `/api/v1/families/members/${world.spouseProfileId}`, { method: 'DELETE' })).status, 204);
    const after = await ok<Assessment>(world.owner, '/api/v1/readiness-assessment/calculate', { method: 'POST' });
    assert.equal(after.coverage.find((item) => item.key === 'continuity')?.state, 'unknown');
    const source = await prisma.legacyReleaseRule.findFirst({ where: { familyId: world.familyId, ownerUserId: world.spouse.user.id } });
    assert.ok(source);
    await prisma.legacyReleaseRule.update({
      where: { id: source.id },
      data: { status: 'ACTIVE', lastOwnerCheckInAt: new Date('2026-01-01T00:00:00.000Z') },
    });
    await evaluateLegacyReleases(new Date('2026-02-01T00:00:00.000Z'), { enabled: true, familyId: world.familyId });
    assert.equal(await prisma.legacyVerificationCase.count({ where: { ruleId: source.id } }), 0);
    assert.equal(legacyAutomationEnabled(), false);
  });
});

async function assertPersonalHandoff(world: World): Promise<void> {
  const personal = await ok<Family>(world.spouse, '/api/v1/families/current');
  assert.notEqual(personal.id, world.familyId);
  const source = await prisma.legacyReleaseRule.findFirst({ where: { familyId: world.familyId, ownerUserId: world.spouse.user.id } });
  assert.equal(source?.status, 'DISABLED');
  const personalRule = await prisma.legacyReleaseRule.findFirst({ where: { familyId: personal.id, ownerUserId: world.spouse.user.id } });
  assert.equal(personalRule?.status, 'PAUSED');
  assert.equal(personalRule?.inactivityDays, 10);
  const setup = await ok<Setup>(world.spouse, '/api/v1/legacy-release-rules/setup');
  assert.equal(setup.confirmedAt, null);
  assert.equal(setup.hasExistingPlan, true);
  assert.equal(setup.helperMemberIds.length, 0);
  assert.equal(setup.selectedItems.some((item) => item.subjectId === world.documentId), true);
  assert.equal(await prisma.legacyPlanHelper.count({ where: { familyId: personal.id, ownerUserId: world.spouse.user.id } }), 0);
  assert.equal(await prisma.legacyItemRecipient.count({ where: { familyId: personal.id, createdByUserId: world.spouse.user.id } }), 0);
  assert.equal(await prisma.legacyReleaseGrant.count({ where: { familyId: personal.id } }), 0);
  assert.equal(await prisma.legacyVerificationCase.count({ where: { familyId: personal.id } }), 0);
  const note = await ok<Note>(world.spouse, `/api/v1/confidential-instructions/${world.noteId}`);
  assert.equal(note.instructionText, 'Spouse only.');
  assert.equal((await call(world.owner, `/api/v1/confidential-instructions/${world.noteId}`)).status, 404);
  assert.equal((await call(world.owner, `/api/v1/documents/${world.documentId}`)).status, 404);
  assert.equal((await call(world.spouse, `/api/v1/documents/${world.documentId}`)).status, 200);
  const ownerRules = await ok<Rule[]>(world.owner, '/api/v1/legacy-release-rules');
  assert.equal(ownerRules.some((rule) => rule.familyId === personal.id), false);
  assert.equal((await call(world.owner, '/api/v1/legacy-release-rules/setup')).status < 500, true);
}

async function household(): Promise<World> {
  const owner = await register('Handoff Owner');
  const spousePhone = nextPhone();
  const helperPhone = nextPhone();
  const spouseProfile = await addMember(owner, 'Handoff Spouse', spousePhone);
  const helperProfile = await addMember(owner, 'Handoff Helper', helperPhone);
  const spouse = await register('Handoff Spouse', spousePhone);
  const helper = await register('Handoff Helper', helperPhone);
  const ownerProfile = (await ok<Member[]>(owner, '/api/v1/families/members')).find((member) => member.userId === owner.user.id);
  assert.ok(ownerProfile);
  const family = await ok<Family>(owner, '/api/v1/families/current');
  const document = await ok<{ id: string }>(spouse, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName: 'Spouse paper.pdf', documentType: 'OTHER', visibility: 'PRIVATE', storageUrl: 'https://files.example/spouse.pdf' }),
  });
  const note = await ok<Note>(spouse, '/api/v1/confidential-instructions', {
    method: 'POST',
    body: JSON.stringify({
      instructionTitle: 'Spouse note',
      instructionCategory: 'FAMILY',
      instructionText: 'Spouse only.',
      releaseTrigger: 'INACTIVITY',
    }),
  });
  return {
    owner,
    spouse,
    helper,
    spousePhone,
    familyId: family.id,
    spouseProfileId: spouseProfile.id,
    ownerProfileId: ownerProfile.id,
    helperProfileId: helperProfile.id,
    documentId: document.id,
    noteId: note.id,
  };
}

async function savePlan(world: World, inactivityDays = 10): Promise<void> {
  await ok(world.spouse, '/api/v1/legacy-release-rules/setup', {
    method: 'PUT',
    body: JSON.stringify({
      currentStep: 4,
      selectedItems: [
        { subjectType: 'DOCUMENT', subjectId: world.documentId },
        { subjectType: 'CONFIDENTIAL', subjectId: world.noteId },
      ],
    }),
  });
  await ok(world.spouse, '/api/v1/legacy-release-rules/setup/helpers', {
    method: 'PUT',
    body: JSON.stringify({ memberIds: [world.ownerProfileId, world.helperProfileId] }),
  });
  await ok(world.spouse, '/api/v1/legacy-release-rules/verification/recipients', {
    method: 'PUT',
    body: JSON.stringify({ subjectType: 'DOCUMENT', subjectId: world.documentId, memberIds: [world.ownerProfileId], password }),
  });
  const existing = await ok<{ id: string; status: string }[]>(world.spouse, '/api/v1/legacy-release-rules');
  if (existing[0]) {
    await ok(world.spouse, `/api/v1/legacy-release-rules/${existing[0].id}`, {
      method: 'PATCH',
      body: JSON.stringify({ inactivityDays, requiredApprovals: 2, ownerReleaseEnabled: false }),
    });
  } else {
    await ok(world.spouse, '/api/v1/legacy-release-rules', {
      method: 'POST',
      body: JSON.stringify({ inactivityDays, requiredApprovals: 2, ownerReleaseEnabled: false, status: 'ACTIVE' }),
    });
  }
  await activateLegacyPlan(base, world.spouse, password);
}

async function releasePlan(world: World): Promise<void> {
  const start = new Date('2026-05-01T00:00:00.000Z');
  await prisma.legacyReleaseRule.updateMany({
    where: { familyId: world.familyId, ownerUserId: world.spouse.user.id },
    data: { lastOwnerCheckInAt: start },
  });
  const missed = new Date(start.getTime() + 10 * day + 60_000);
  const afterGrace = new Date(missed.getTime() + 72 * 60 * 60 * 1000 + 60_000);
  const afterFinal = new Date(afterGrace.getTime() + 48 * 60 * 60 * 1000 + 60_000);
  await evaluateLegacyReleases(missed, { enabled: true, familyId: world.familyId });
  await simulateConfirmedOwnerContact(world.familyId, 'GRACE_OWNER');
  await evaluateLegacyReleases(afterGrace, { enabled: true, familyId: world.familyId });
  const ownerRequest = await prisma.legacyVerificationRequest.findFirst({ where: { helperUserId: world.owner.user.id, case: { familyId: world.familyId } }, orderBy: { createdAt: 'desc' } });
  const helperRequest = await prisma.legacyVerificationRequest.findFirst({ where: { helperUserId: world.helper.user.id, case: { familyId: world.familyId } }, orderBy: { createdAt: 'desc' } });
  assert.ok(ownerRequest && helperRequest);
  await respondToRequest(world.familyId, world.owner.user.id, ownerRequest.id, 'APPROVE', password, afterGrace);
  await respondToRequest(world.familyId, world.helper.user.id, helperRequest.id, 'APPROVE', password, afterGrace);
  await evaluateLegacyReleases(afterGrace, { enabled: true, familyId: world.familyId });
  await simulateConfirmedOwnerContact(world.familyId, 'FINAL_OWNER');
  await evaluateLegacyReleases(afterFinal, { enabled: true, familyId: world.familyId });
  assert.equal(await prisma.legacyReleaseGrant.count({ where: { familyId: world.familyId, revokedAt: null } }) > 0, true);
}

type World = {
  owner: Auth;
  spouse: Auth;
  helper: Auth;
  spousePhone: string;
  familyId: string;
  spouseProfileId: string;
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
