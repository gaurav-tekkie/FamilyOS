import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { legacyAutomationEnabled } from './modules/legacy/legacy-release.service.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'LegacySim1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string } };

before(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl?.endsWith('/familyos_test')) throw new Error('Refusing to test against a non-test database');
  process.env.LEGACY_SIMULATION = 'true';
  applyTestMigrations();
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (!server) return;
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe('legacy simulation isolation', () => {
  it('keeps production automation disabled', () => {
    assert.equal(legacyAutomationEnabled(), false);
  });

  it('rejects simulation when the dedicated flag is off', async () => {
    const owner = await register('Normal Owner');
    process.env.LEGACY_SIMULATION = 'false';
    const response = await call(owner, '/api/v1/legacy-simulation/scenario', { method: 'POST' });
    process.env.LEGACY_SIMULATION = 'true';
    assert.equal(response.status, 404);
  });

  it('rejects simulation in production mode', async () => {
    const owner = await register('Prod Owner');
    const previous = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const response = await call(owner, '/api/v1/legacy-simulation/status');
    process.env.NODE_ENV = previous;
    assert.equal(response.status, 404);
  });

  it('rejects a normal household and does not accept a client family id', async () => {
    const stranger = await register('Outside Owner');
    const created = await call(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'legacy.sim.owner@example.test', password }),
    });
    if (created.status >= 300) {
      await ok(stranger, '/api/v1/legacy-simulation/scenario', { method: 'POST' });
    }
    const dashboard = await call(stranger, '/api/v1/legacy-simulation/dashboard');
    assert.equal(dashboard.status, 403);
    const clock = await call(stranger, '/api/v1/legacy-simulation/clock', {
      method: 'POST',
      body: JSON.stringify({ step: 'MISSED_CHECK_IN', familyId: '00000000-0000-4000-8000-000000000000' }),
    });
    assert.equal(clock.status, 403);
    const evaluate = await call(stranger, '/api/v1/legacy-simulation/evaluate', { method: 'POST' });
    assert.equal(evaluate.status, 403);
  });

  it('runs the verified release path only for the synthetic household', async () => {
    const outsider = await register('Clock Outsider');
    const outsiderFamily = await ok<{ id: string }>(outsider, '/api/v1/families/current');
    const bootstrap = await register('Bootstrap');
    const created = await call(bootstrap, '/api/v1/legacy-simulation/scenario', { method: 'POST' });
    if (created.status === 403) {
      const existingOwner = await login('legacy.sim.owner@example.test');
      await ok(existingOwner, '/api/v1/legacy-simulation/scenario', { method: 'POST' });
    } else {
      assert.equal(created.status < 300, true, JSON.stringify(created.body));
    }
    const owner = await login('legacy.sim.owner@example.test');
    const helperA = await login('legacy.sim.helper.a@example.test');
    const helperB = await login('legacy.sim.helper.b@example.test');
    const recipient = await login('legacy.sim.recipient@example.test');
    const family = await ok<{ id: string }>(owner, '/api/v1/families/current');
    assert.equal(family.id === outsiderFamily.id, false);

    const catalog = await ok<{ items: Array<{ subjectType: string; subjectId: string; title: string }>; people: Array<{ memberId: string; name: string }> }>(
      owner,
      '/api/v1/legacy-release-rules/verification/catalog',
    );
    const recipientPerson = catalog.people.find((person) => person.name === 'Legacy Test Recipient');
    const helperPeople = catalog.people.filter((person) => person.name.startsWith('Legacy Test Helper'));
    assert.ok(recipientPerson);
    assert.equal(helperPeople.length, 2);
    const shared = catalog.items.find((item) => item.title.includes('shared'));
    const privateItem = catalog.items.find((item) => item.title.includes('private'));
    assert.ok(shared && privateItem);
    await ok(owner, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: shared.subjectType, subjectId: shared.subjectId, memberIds: [recipientPerson.memberId], password }),
    });
    await ok(owner, '/api/v1/legacy-release-rules/setup/exclusions', {
      method: 'PUT',
      body: JSON.stringify({ items: catalog.items.filter((item) => item.subjectId !== shared.subjectId).map((item) => ({ subjectType: item.subjectType, subjectId: item.subjectId })) }),
    });
    await ok(owner, '/api/v1/legacy-release-rules/setup/helpers', {
      method: 'PUT',
      body: JSON.stringify({ memberIds: helperPeople.map((person) => person.memberId) }),
    });
    await ok(owner, '/api/v1/legacy-release-rules', {
      method: 'POST',
      body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: true, status: 'PAUSED' }),
    });
    await ok(owner, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
    await ok(owner, '/api/v1/legacy-release-rules/setup/activate', { method: 'POST', body: JSON.stringify({ password }) });

    await ok(owner, '/api/v1/legacy-simulation/clock', { method: 'POST', body: JSON.stringify({ step: 'MISSED_CHECK_IN' }) });
    assert.equal((await latestCase(family.id))?.state, 'GRACE_PERIOD');
    assert.equal(await grantCount(family.id), 0);
    await ok(owner, '/api/v1/legacy-simulation/clock', { method: 'POST', body: JSON.stringify({ step: 'AFTER_GRACE' }) });
    assert.equal((await latestCase(family.id))?.state, 'ON_HOLD');
    assert.equal(await grantCount(family.id), 0);

    await ok(owner, '/api/v1/legacy-simulation/scenario', { method: 'POST' });
    const ownerAgain = await login('legacy.sim.owner@example.test');
    const helperA2 = await login('legacy.sim.helper.a@example.test');
    const helperB2 = await login('legacy.sim.helper.b@example.test');
    const recipient2 = await login('legacy.sim.recipient@example.test');
    const family2 = await ok<{ id: string }>(ownerAgain, '/api/v1/families/current');
    const catalog2 = await ok<{ items: Array<{ subjectType: string; subjectId: string; title: string }>; people: Array<{ memberId: string; name: string }> }>(
      ownerAgain,
      '/api/v1/legacy-release-rules/verification/catalog',
    );
    const recipientPerson2 = catalog2.people.find((person) => person.name === 'Legacy Test Recipient');
    const helpers2 = catalog2.people.filter((person) => person.name.startsWith('Legacy Test Helper'));
    const shared2 = catalog2.items.find((item) => item.title.includes('shared'));
    assert.ok(recipientPerson2 && shared2);
    await ok(ownerAgain, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: shared2.subjectType, subjectId: shared2.subjectId, memberIds: [recipientPerson2.memberId], password }),
    });
    await ok(ownerAgain, '/api/v1/legacy-release-rules/setup/exclusions', {
      method: 'PUT',
      body: JSON.stringify({ items: catalog2.items.filter((item) => item.subjectId !== shared2.subjectId).map((item) => ({ subjectType: item.subjectType, subjectId: item.subjectId })) }),
    });
    await ok(ownerAgain, '/api/v1/legacy-release-rules/setup/helpers', {
      method: 'PUT',
      body: JSON.stringify({ memberIds: helpers2.map((person) => person.memberId) }),
    });
    await ok(ownerAgain, '/api/v1/legacy-release-rules', {
      method: 'POST',
      body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: true, status: 'PAUSED' }),
    });
    await ok(ownerAgain, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
    await ok(ownerAgain, '/api/v1/legacy-release-rules/setup/activate', { method: 'POST', body: JSON.stringify({ password }) });
    await ok(ownerAgain, '/api/v1/legacy-simulation/clock', { method: 'POST', body: JSON.stringify({ step: 'MISSED_CHECK_IN' }) });
    await ok(ownerAgain, '/api/v1/legacy-simulation/owner-notice', {
      method: 'POST',
      body: JSON.stringify({ purpose: 'GRACE_OWNER', outcome: 'SIMULATED_DELIVERED' }),
    });
    const delivered = await prisma.legacyNotificationAttempt.count({
      where: { familyId: family2.id, purpose: 'GRACE_OWNER', status: 'DELIVERED' },
    });
    assert.equal(delivered, 0);
    await ok(ownerAgain, '/api/v1/legacy-simulation/clock', { method: 'POST', body: JSON.stringify({ step: 'AFTER_GRACE' }) });
    assert.equal((await latestCase(family2.id))?.state, 'AWAITING_HELPER_APPROVAL');

    const statusA = await ok<{ requestId: string | null }>(helperA2, '/api/v1/legacy-release-rules/verification');
    const statusB = await ok<{ requestId: string | null }>(helperB2, '/api/v1/legacy-release-rules/verification');
    assert.ok(statusA.requestId && statusB.requestId);
    const stolen = await call(helperA2, `/api/v1/legacy-release-rules/verification/requests/${statusB.requestId}`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'APPROVE', password }),
    });
    assert.equal(stolen.status, 404);
    await ok(helperA2, `/api/v1/legacy-release-rules/verification/requests/${statusA.requestId}`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'APPROVE', password }),
    });
    await ok(ownerAgain, '/api/v1/legacy-simulation/evaluate', { method: 'POST' });
    assert.equal((await latestCase(family2.id))?.state, 'AWAITING_HELPER_APPROVAL');
    assert.equal(await grantCount(family2.id), 0);
    const prematureFinal = await call(ownerAgain, '/api/v1/legacy-simulation/clock', {
      method: 'POST',
      body: JSON.stringify({ step: 'AFTER_FINAL' }),
    });
    assert.equal(prematureFinal.status, 409);
    assert.equal(await grantCount(family2.id), 0);
    await ok(helperB2, `/api/v1/legacy-release-rules/verification/requests/${statusB.requestId}`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'APPROVE', password }),
    });
    assert.equal((await latestCase(family2.id))?.state, 'AWAITING_HELPER_APPROVAL');
    const duplicateStart = await call(ownerAgain, '/api/v1/legacy-simulation/clock', {
      method: 'POST',
      body: JSON.stringify({ step: 'MISSED_CHECK_IN' }),
    });
    assert.equal(duplicateStart.status, 409);
    assert.equal(await prisma.legacyVerificationCase.count({ where: { familyId: family2.id } }), 1);
    await ok(ownerAgain, '/api/v1/legacy-simulation/evaluate', { method: 'POST' });
    assert.equal((await latestCase(family2.id))?.state, 'FINAL_NOTICE');
    assert.equal(await grantCount(family2.id), 0);
    assert.equal(await prisma.legacyVerificationCase.count({ where: { familyId: family2.id } }), 1);
    await ok(ownerAgain, '/api/v1/legacy-simulation/owner-notice', {
      method: 'POST',
      body: JSON.stringify({ purpose: 'FINAL_OWNER', outcome: 'SIMULATED_DELIVERED' }),
    });
    await ok(ownerAgain, '/api/v1/legacy-simulation/clock', { method: 'POST', body: JSON.stringify({ step: 'AFTER_FINAL' }) });
    assert.equal((await latestCase(family2.id))?.state, 'RELEASED');
    assert.equal(await grantCount(family2.id) > 0, true);
    assert.equal((await call(recipient2, `/api/v1/documents/${shared2.subjectId}`)).status, 200);
    const privateDoc = catalog2.items.find((item) => item.title.includes('private'));
    assert.ok(privateDoc);
    assert.equal((await call(recipient2, `/api/v1/documents/${privateDoc.subjectId}`)).status, 404);
    assert.equal((await call(outsider, `/api/v1/documents/${shared2.subjectId}`)).status, 404);
    assert.equal(await prisma.legacyVerificationCase.count({ where: { familyId: outsiderFamily.id } }), 0);
    const events = await prisma.legacySimulationEvent.findMany({ where: { familyId: family2.id } });
    assert.equal(events.some((event) => event.eventType === 'CLOCK_ADVANCED'), true);
    assert.equal(events.some((event) => /password|token/i.test(event.message)), false);
  });

  it('holds the case when a helper disputes and writes no grant', async () => {
    const bootstrap = await login('legacy.sim.owner@example.test');
    await ok(bootstrap, '/api/v1/legacy-simulation/scenario', { method: 'POST' });
    const owner = await login('legacy.sim.owner@example.test');
    const helperA = await login('legacy.sim.helper.a@example.test');
    const family = await ok<{ id: string }>(owner, '/api/v1/families/current');
    await preparePlan(owner);
    await ok(owner, '/api/v1/legacy-simulation/clock', { method: 'POST', body: JSON.stringify({ step: 'MISSED_CHECK_IN' }) });
    await ok(owner, '/api/v1/legacy-simulation/owner-notice', {
      method: 'POST',
      body: JSON.stringify({ purpose: 'GRACE_OWNER', outcome: 'SIMULATED_DELIVERED' }),
    });
    await ok(owner, '/api/v1/legacy-simulation/clock', { method: 'POST', body: JSON.stringify({ step: 'AFTER_GRACE' }) });
    const statusA = await ok<{ disputeRequestId: string | null; requestId: string | null }>(helperA, '/api/v1/legacy-release-rules/verification');
    const requestId = statusA.disputeRequestId ?? statusA.requestId;
    assert.ok(requestId);
    await ok(helperA, `/api/v1/legacy-release-rules/verification/requests/${requestId}`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'DISPUTE', password }),
    });
    assert.equal((await latestCase(family.id))?.state, 'ON_HOLD');
    assert.equal(await grantCount(family.id), 0);
    const helperB = await login('legacy.sim.helper.b@example.test');
    const mistaken = await ok<{ status: string; caseState: string; caseResumed: boolean; grantsCreated: boolean }>(
      helperA,
      `/api/v1/legacy-release-rules/verification/requests/${requestId}/mistake`,
      { method: 'POST', body: JSON.stringify({ password }) },
    );
    assert.equal(mistaken.status, 'MISTAKE_REPORTED');
    assert.equal(mistaken.caseState, 'ON_HOLD');
    assert.equal(mistaken.caseResumed, false);
    assert.equal(mistaken.grantsCreated, false);
    const otherHelper = await call(helperB, `/api/v1/legacy-release-rules/verification/requests/${requestId}/mistake`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    assert.equal(otherHelper.status, 404);
    assert.equal((await latestCase(family.id))?.state, 'ON_HOLD');
    assert.equal(await grantCount(family.id), 0);
    const heldEvaluate = await call(owner, '/api/v1/legacy-simulation/evaluate', { method: 'POST' });
    const heldClock = await call(owner, '/api/v1/legacy-simulation/clock', {
      method: 'POST',
      body: JSON.stringify({ step: 'AFTER_FINAL' }),
    });
    const heldRestart = await call(owner, '/api/v1/legacy-simulation/clock', {
      method: 'POST',
      body: JSON.stringify({ step: 'MISSED_CHECK_IN' }),
    });
    assert.equal(heldEvaluate.status, 409);
    assert.equal(heldClock.status, 409);
    assert.equal(heldRestart.status, 409);
    assert.equal((await latestCase(family.id))?.state, 'ON_HOLD');
    assert.equal(await grantCount(family.id), 0);
    assert.equal(await prisma.legacyVerificationCase.count({ where: { familyId: family.id } }), 1);
    const simulationEvents = await prisma.legacySimulationEvent.findMany({ where: { familyId: family.id } });
    assert.equal(simulationEvents.some((event) => event.eventType === 'DISPUTE_MISTAKE_REPORTED'), true);
  });
});

async function preparePlan(owner: Auth): Promise<void> {
  const catalog = await ok<{ items: Array<{ subjectType: string; subjectId: string; title: string }>; people: Array<{ memberId: string; name: string }> }>(
    owner,
    '/api/v1/legacy-release-rules/verification/catalog',
  );
  const recipientPerson = catalog.people.find((person) => person.name === 'Legacy Test Recipient');
  const helpers = catalog.people.filter((person) => person.name.startsWith('Legacy Test Helper'));
  const shared = catalog.items.find((item) => item.title.includes('shared'));
  assert.ok(recipientPerson && shared);
  await ok(owner, '/api/v1/legacy-release-rules/verification/recipients', {
    method: 'PUT',
    body: JSON.stringify({ subjectType: shared.subjectType, subjectId: shared.subjectId, memberIds: [recipientPerson.memberId], password }),
  });
  await ok(owner, '/api/v1/legacy-release-rules/setup/exclusions', {
    method: 'PUT',
    body: JSON.stringify({ items: catalog.items.filter((item) => item.subjectId !== shared.subjectId).map((item) => ({ subjectType: item.subjectType, subjectId: item.subjectId })) }),
  });
  await ok(owner, '/api/v1/legacy-release-rules/setup/helpers', {
    method: 'PUT',
    body: JSON.stringify({ memberIds: helpers.map((person) => person.memberId) }),
  });
  await ok(owner, '/api/v1/legacy-release-rules', {
    method: 'POST',
    body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: true, status: 'PAUSED' }),
  });
  await ok(owner, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
  await ok(owner, '/api/v1/legacy-release-rules/setup/activate', { method: 'POST', body: JSON.stringify({ password }) });
}

async function latestCase(familyId: string) {
  return prisma.legacyVerificationCase.findFirst({ where: { familyId }, orderBy: { createdAt: 'desc' } });
}

async function grantCount(familyId: string): Promise<number> {
  return prisma.legacyReleaseGrant.count({ where: { familyId, revokedAt: null } });
}

async function register(fullName: string): Promise<Auth> {
  phones += 1;
  const mobile = `6${String(Date.now()).slice(-8)}${phones % 10}`;
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password: 'password1' }) });
}

async function login(email: string): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
}

async function ok<T>(auth: Auth | null, path: string, init?: RequestInit): Promise<T> {
  const response = await call(auth, path, init);
  assert.equal(response.status < 300, true, `${init?.method ?? 'GET'} ${path} -> ${response.status} ${JSON.stringify(response.body)}`);
  return response.body as T;
}

async function call(auth: Auth | null, path: string, init: RequestInit = {}): Promise<{ status: number; body: unknown }> {
  const headers = new Headers(init.headers);
  if (auth) headers.set('authorization', `Bearer ${auth.accessToken}`);
  if (init.body && !(init.body instanceof FormData)) headers.set('content-type', 'application/json');
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) as unknown : null };
}
