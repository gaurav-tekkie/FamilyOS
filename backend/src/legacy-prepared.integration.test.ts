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
type Member = { id: string; userId: string | null; relationship: string; isExecutor: boolean };
type Verification = { helperPlanStatus: string; helperPlanMessage: string; eligibleHelperCount: number; automaticReleaseActive: boolean };
type Rule = { id: string; requiredApprovals: number; status: string };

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

describe('prepared-only legacy plans', () => {
  it('saves a plan with no trusted helpers and does not release it', async () => {
    const world = await setup({ helpers: 0, approvals: 2 });
    const status = await verification(world.owner);
    assert.equal(status.helperPlanStatus, 'Needs helpers');
    assert.equal(status.helperPlanMessage, 'Your plan is saved. Add trusted helpers when you\'re ready.');
    assert.equal(status.automaticReleaseActive, false);
    await runClock(world);
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await sees(world.parul, world.documentId), false);
    assert.equal((await rules(world.owner)).some((rule) => rule.id === world.ruleId), true);
  });

  it('saves a plan with one trusted helper as prepared-only', async () => {
    const world = await setup({ helpers: 1, approvals: 2 });
    const status = await verification(world.owner);
    assert.equal(status.eligibleHelperCount, 1);
    assert.equal(status.helperPlanStatus, 'Prepared');
    assert.equal(status.helperPlanMessage, 'Your plan is saved. Add one more trusted helper to enable verified release.');
    assert.equal(status.automaticReleaseActive, false);
    await runClock(world);
    assert.notEqual((await latest(world.familyId))?.state, 'RELEASED');
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await sees(world.parul, world.documentId), false);
  });

  it('treats two eligible helpers as enough to satisfy the minimum', async () => {
    const world = await setup({ helpers: 2, approvals: 2 });
    const status = await verification(world.owner);
    assert.equal(status.eligibleHelperCount, 2);
    assert.equal(status.helperPlanStatus, 'Ready for verification');
    assert.equal(status.helperPlanMessage, 'Your trusted helpers are selected. Review the remaining setup requirements.');
    assert.equal(status.automaticReleaseActive, false);
    assert.equal(legacyAutomationEnabled(), false);
  });

  it('counts two helper profiles for the same person once', async () => {
    const world = await setup({ helpers: 1, approvals: 2 });
    await prisma.familyMember.create({
      data: {
        familyId: world.familyId,
        userId: world.parul.user.id,
        fullName: 'Parul Helper copy',
        relationship: 'SIBLING',
        isExecutor: true,
        accessLevel: 0,
      },
    });
    const status = await verification(world.owner);
    assert.equal(status.eligibleHelperCount, 1);
    assert.equal(status.helperPlanStatus, 'Prepared');
    await runClock(world);
    assert.equal(await grantCount(world.familyId), 0);
  });

  it('rejects the owner as their own trusted helper', async () => {
    const world = await setup({ helpers: 0, approvals: 2 });
    const members = await ok<Member[]>(world.owner, '/api/v1/families/members');
    const self = members.find((member) => member.userId === world.owner.user.id || member.relationship === 'SELF');
    assert.ok(self);
    const response = await call(world.owner, `/api/v1/families/members/${self.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isExecutor: true, accessLevel: 0 }),
    });
    assert.equal(response.status, 400);
    assert.equal((await verification(world.owner)).eligibleHelperCount, 0);
  });

  it('blocks release when one of two helpers becomes inactive', async () => {
    const world = await setup({ helpers: 2, approvals: 2 });
    await reachFinal(world);
    await prisma.familyMember.update({ where: { id: world.otherProfileId }, data: { isExecutor: false } });
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await sees(world.parul, world.documentId), false);
  });

  it('blocks release when one helper leaves the household', async () => {
    const world = await setup({ helpers: 2, approvals: 2 });
    await reachFinal(world);
    await ok(world.other, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    assert.notEqual((await latest(world.familyId))?.state, 'RELEASED');
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await sees(world.parul, world.documentId), false);
  });

  it('keeps an existing one-helper plan and its recipients', async () => {
    const world = await setup({ helpers: 1, approvals: 2 });
    await runClock(world);
    const saved = await rules(world.owner);
    assert.equal(saved.some((rule) => rule.id === world.ruleId && rule.status === 'PAUSED'), true);
    const recipients = await prisma.legacyItemRecipient.count({ where: { familyId: world.familyId, subjectId: world.documentId } });
    assert.equal(recipients, 1);
    assert.equal(await sees(world.parul, world.documentId), false);
  });

  it('does not release on one approval when two are required', async () => {
    const world = await setup({ helpers: 2, approvals: 2 });
    await reachHelpers(world);
    await respondToRequest(world.familyId, world.parul.user.id, await requestId(world.familyId, world.parul.user.id), 'APPROVE', password, world.afterGrace);
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    assert.equal((await latest(world.familyId))?.state, 'AWAITING_HELPER_APPROVAL');
    assert.equal(await grantCount(world.familyId), 0);
  });

  it('does not let a saved approval count of one bypass the minimum', async () => {
    const world = await setup({ helpers: 2, approvals: 1 });
    assert.equal((await rules(world.owner)).find((rule) => rule.id === world.ruleId)?.requiredApprovals, 1);
    await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await sees(world.parul, world.documentId), false);
  });

  it('blocks release when a helper is removed during verification', async () => {
    const world = await setup({ helpers: 2, approvals: 2 });
    await reachHelpers(world);
    await prisma.familyMember.update({ where: { id: world.otherProfileId }, data: { isExecutor: false } });
    await respondToRequest(world.familyId, world.parul.user.id, await requestId(world.familyId, world.parul.user.id), 'APPROVE', password, world.afterGrace);
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    assert.equal((await latest(world.familyId))?.state, 'ON_HOLD');
    assert.equal(await grantCount(world.familyId), 0);
  });

  it('does not count a helper profile that has no verified account', async () => {
    const world = await setup({ helpers: 0, approvals: 2 });
    const unverified = await ok<Member>(world.owner, '/api/v1/families/members', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Outside Friend', relationship: 'SIBLING', isExecutor: true }),
    });
    await prisma.familyMember.update({ where: { id: unverified.id }, data: { isVerified: true, isExecutor: true } });
    const status = await verification(world.owner);
    assert.equal(status.eligibleHelperCount, 0);
    assert.equal(status.helperPlanStatus, 'Needs helpers');
    await runClock(world);
    assert.equal(await grantCount(world.familyId), 0);
  });

  it('does not grant access when recipients are saved', async () => {
    const world = await setup({ helpers: 1, approvals: 2 });
    assert.equal(await sees(world.parul, world.documentId), false);
    assert.equal(await grantCount(world.familyId), 0);
  });

  it('leaves automatic release off unless the process flag is set', async () => {
    const world = await setup({ helpers: 2, approvals: 2 });
    assert.equal(legacyAutomationEnabled(), false);
    assert.equal(await evaluateLegacyReleases(world.missed), 0);
    assert.equal(await latest(world.familyId), null);
    assert.equal((await verification(world.owner)).automaticReleaseActive, false);
  });
});

type World = {
  owner: Auth;
  parul: Auth;
  other: Auth;
  familyId: string;
  documentId: string;
  ruleId: string;
  parulProfileId: string;
  otherProfileId: string;
  missed: Date;
  afterGrace: Date;
  afterFinal: Date;
};

async function setup(options: { helpers: 0 | 1 | 2; approvals: number }): Promise<World> {
  const owner = await register('Prepared Owner');
  const parulPhone = nextPhone();
  const otherPhone = nextPhone();
  const parulProfile = await ok<Member>(owner, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName: 'Parul Helper', relationship: 'SPOUSE', mobile: parulPhone }) });
  const otherProfile = await ok<Member>(owner, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName: 'Other Helper', relationship: 'SIBLING', mobile: otherPhone }) });
  const parul = await register('Parul Helper', parulPhone);
  const other = await register('Other Helper', otherPhone);
  if (options.helpers >= 1) {
    await ok(owner, `/api/v1/families/members/${parulProfile.id}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: true, accessLevel: 0 }) });
  }
  if (options.helpers >= 2) {
    await ok(owner, `/api/v1/families/members/${otherProfile.id}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: true, accessLevel: 0 }) });
  }
  const family = await ok<{ id: string }>(owner, '/api/v1/families/current');
  const document = await ok<{ id: string }>(owner, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName: 'Term insurance.pdf', documentType: 'INSURANCE', visibility: 'PRIVATE', storageUrl: 'https://files.example/term.pdf' }),
  });
  await ok(owner, '/api/v1/legacy-release-rules/verification/recipients', {
    method: 'PUT',
    body: JSON.stringify({ subjectType: 'DOCUMENT', subjectId: document.id, memberIds: [parulProfile.id], password }),
  });
  const rule = await ok<Rule>(owner, '/api/v1/legacy-release-rules', {
    method: 'POST',
    body: JSON.stringify({ inactivityDays: 10, requiredApprovals: options.approvals, ownerReleaseEnabled: true, status: 'ACTIVE' }),
  });
  if (options.helpers >= 2 && options.approvals >= 2) await activateLegacyPlan(base, owner, password);
  else if (options.approvals < 2) {
    await prisma.legacyReleaseRule.update({ where: { id: rule.id }, data: { status: 'ACTIVE' } });
  }
  const start = new Date('2026-04-01T00:00:00.000Z');
  await prisma.legacyReleaseRule.updateMany({ where: { familyId: family.id, ownerUserId: owner.user.id }, data: { lastOwnerCheckInAt: start } });
  const missed = new Date(start.getTime() + 10 * day + 60_000);
  const afterGrace = new Date(missed.getTime() + 72 * 60 * 60 * 1000 + 60_000);
  return {
    owner, parul, other, familyId: family.id, documentId: document.id, ruleId: rule.id,
    parulProfileId: parulProfile.id, otherProfileId: otherProfile.id, missed, afterGrace,
    afterFinal: new Date(afterGrace.getTime() + 48 * 60 * 60 * 1000 + 60_000),
  };
}

async function runClock(world: World): Promise<void> {
  await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
  await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
  await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
}

async function reachHelpers(world: World): Promise<void> {
  await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
  await simulateConfirmedOwnerContact(world.familyId, 'GRACE_OWNER');
  await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
  assert.equal((await latest(world.familyId))?.state, 'AWAITING_HELPER_APPROVAL');
}

async function reachFinal(world: World): Promise<void> {
  await reachHelpers(world);
  await respondToRequest(world.familyId, world.parul.user.id, await requestId(world.familyId, world.parul.user.id), 'APPROVE', password, world.afterGrace);
  await respondToRequest(world.familyId, world.other.user.id, await requestId(world.familyId, world.other.user.id), 'APPROVE', password, world.afterGrace);
  await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
  assert.equal((await latest(world.familyId))?.state, 'FINAL_NOTICE');
  await simulateConfirmedOwnerContact(world.familyId, 'FINAL_OWNER');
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

async function verification(auth: Auth): Promise<Verification> {
  return ok<Verification>(auth, '/api/v1/legacy-release-rules/verification');
}

async function rules(auth: Auth): Promise<Rule[]> {
  return ok<Rule[]>(auth, '/api/v1/legacy-release-rules');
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
