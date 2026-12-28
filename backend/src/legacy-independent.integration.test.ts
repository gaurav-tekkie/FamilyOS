import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { activateLegacyPlan } from './test/legacy-activate.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string } };
type Member = { id: string; userId: string | null; fullName: string };
type Catalog = {
  canManage: boolean;
  items: { subjectType: string; subjectId: string; title: string; recipients: { memberId: string }[] }[];
  people: { memberId: string; name: string; eligible: boolean }[];
};
type Setup = {
  confirmedAt: string | null;
  hasExistingPlan: boolean;
  helperMemberIds?: string[];
  completeness: { preparedCount: number };
};
type Rule = { id: string; inactivityDays: number | null; ownerReleaseEnabled: boolean };

before(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl?.endsWith('/familyos_test')) throw new Error('Refusing to test against a non-test database');
  applyTestMigrations();
  const constrained = new pg.Client({ connectionString: databaseUrl });
  await constrained.connect();
  await constrained.query(`CREATE UNIQUE INDEX IF NOT EXISTS uq_family_memberships_one_owner ON family_memberships (family_id) WHERE role = 'OWNER'`);
  await constrained.end();
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (!server) return;
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe('independent Legacy plans', () => {
  it('lets each adult keep a private plan and name the other person', async () => {
    const world = await setup();
    const ownerCatalog = await ok<Catalog>(world.owner, '/api/v1/legacy-release-rules/verification/catalog');
    const parulCatalog = await ok<Catalog>(world.parul, '/api/v1/legacy-release-rules/verification/catalog');
    assert.equal(ownerCatalog.canManage, true);
    assert.equal(parulCatalog.canManage, true);
    assert.equal(ownerCatalog.items.some((item) => item.subjectId === world.axisId), true);
    assert.equal(ownerCatalog.items.some((item) => item.subjectId === world.kotakId), false);
    assert.equal(parulCatalog.items.some((item) => item.subjectId === world.kotakId), true);
    assert.equal(parulCatalog.items.some((item) => item.subjectId === world.axisId), false);
    assert.equal(parulCatalog.people.some((person) => person.memberId === world.ownerProfileId && person.eligible), true);

    await ok(world.owner, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'ASSET', subjectId: world.axisId, memberIds: [world.parulProfileId], password }),
    });
    await ok(world.owner, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'CONFIDENTIAL', subjectId: world.ownerNoteId, memberIds: [world.parulProfileId], password }),
    });
    await ok(world.parul, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'ASSET', subjectId: world.kotakId, memberIds: [world.ownerProfileId], password }),
    });
    await ok(world.parul, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'DOCUMENT', subjectId: world.insuranceId, memberIds: [world.ownerProfileId], password }),
    });

    const ownerAfter = await ok<Catalog>(world.owner, '/api/v1/legacy-release-rules/verification/catalog');
    const parulAfter = await ok<Catalog>(world.parul, '/api/v1/legacy-release-rules/verification/catalog');
    assert.deepEqual(ownerAfter.items.find((item) => item.subjectId === world.axisId)?.recipients.map((row) => row.memberId), [world.parulProfileId]);
    assert.deepEqual(parulAfter.items.find((item) => item.subjectId === world.kotakId)?.recipients.map((row) => row.memberId), [world.ownerProfileId]);
    assert.equal(await seesAsset(world.parul, world.axisId), false);
    assert.equal(await seesAsset(world.owner, world.kotakId), false);
    assert.equal((await call(world.parul, `/api/v1/confidential-instructions/${world.ownerNoteId}`)).status, 404);
  });

  it('keeps setup, helpers, check-in, and delete on the plan author', async () => {
    const world = await setup();
    await ok(world.owner, '/api/v1/legacy-release-rules/setup', {
      method: 'PUT',
      body: JSON.stringify({ currentStep: 4, selectedItems: [{ subjectType: 'ASSET', subjectId: world.axisId }] }),
    });
    await ok(world.parul, '/api/v1/legacy-release-rules/setup', {
      method: 'PUT',
      body: JSON.stringify({ currentStep: 3, selectedItems: [{ subjectType: 'ASSET', subjectId: world.kotakId }] }),
    });
    await ok(world.owner, '/api/v1/legacy-release-rules/setup/helpers', {
      method: 'PUT',
      body: JSON.stringify({ memberIds: [world.parulProfileId, world.otherProfileId] }),
    });
    await ok(world.parul, '/api/v1/legacy-release-rules/setup/helpers', {
      method: 'PUT',
      body: JSON.stringify({ memberIds: [world.ownerProfileId, world.otherProfileId] }),
    });
    await ok(world.owner, '/api/v1/legacy-release-rules', {
      method: 'POST',
      body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: true, status: 'ACTIVE' }),
    });
    await ok(world.parul, '/api/v1/legacy-release-rules', {
      method: 'POST',
      body: JSON.stringify({ inactivityDays: 30, requiredApprovals: 2, ownerReleaseEnabled: true, status: 'ACTIVE' }),
    });
    await ok(world.owner, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
    await ok(world.parul, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
    await activateLegacyPlan(base, world.owner, password);
    await activateLegacyPlan(base, world.parul, password);

    const ownerSetup = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup');
    const parulSetup = await ok<Setup>(world.parul, '/api/v1/legacy-release-rules/setup');
    assert.equal(ownerSetup.hasExistingPlan, true);
    assert.equal(parulSetup.hasExistingPlan, true);
    assert.deepEqual([...(ownerSetup.helperMemberIds ?? [])].sort(), [world.parulProfileId, world.otherProfileId].sort());
    assert.deepEqual([...(parulSetup.helperMemberIds ?? [])].sort(), [world.ownerProfileId, world.otherProfileId].sort());

    const ownerRules = await ok<Rule[]>(world.owner, '/api/v1/legacy-release-rules');
    const parulRules = await ok<Rule[]>(world.parul, '/api/v1/legacy-release-rules');
    assert.equal(ownerRules.length, 1);
    assert.equal(parulRules.length, 1);
    assert.equal(ownerRules[0]?.inactivityDays, 10);
    assert.equal(parulRules[0]?.inactivityDays, 30);
    assert.equal((await call(world.parul, `/api/v1/legacy-release-rules/${ownerRules[0]?.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ inactivityDays: 90 }),
    })).status, 404);

    await ok(world.owner, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'ASSET', subjectId: world.axisId, memberIds: [world.parulProfileId], password }),
    });
    await ok(world.parul, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'ASSET', subjectId: world.kotakId, memberIds: [world.ownerProfileId], password }),
    });
    assert.equal((await call(world.parul, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'ASSET', subjectId: world.axisId, memberIds: [world.otherProfileId], password }),
    })).status, 404);
    assert.equal((await call(world.owner, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'ASSET', subjectId: world.kotakId, memberIds: [world.parulProfileId], password }),
    })).status, 404);

    const ownerCheckIn = new Date('2026-05-01T00:00:00.000Z');
    await prisma.legacyReleaseRule.updateMany({ where: { familyId: world.familyId, ownerUserId: world.owner.user.id }, data: { lastOwnerCheckInAt: ownerCheckIn } });
    await prisma.legacyReleaseRule.updateMany({ where: { familyId: world.familyId, ownerUserId: world.parul.user.id }, data: { lastOwnerCheckInAt: ownerCheckIn } });
    await ok(world.parul, '/api/v1/families/current/check-in', { method: 'POST' });
    const ownerRule = await prisma.legacyReleaseRule.findUnique({ where: { familyId_ownerUserId: { familyId: world.familyId, ownerUserId: world.owner.user.id } } });
    const parulRule = await prisma.legacyReleaseRule.findUnique({ where: { familyId_ownerUserId: { familyId: world.familyId, ownerUserId: world.parul.user.id } } });
    assert.equal(ownerRule?.lastOwnerCheckInAt.toISOString(), ownerCheckIn.toISOString());
    assert.notEqual(parulRule?.lastOwnerCheckInAt.toISOString(), ownerCheckIn.toISOString());

    await ok(world.owner, '/api/v1/legacy-release-rules/setup/delete', { method: 'POST', body: JSON.stringify({ password }) });
    const ownerCleared = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup');
    const parulKept = await ok<Setup>(world.parul, '/api/v1/legacy-release-rules/setup');
    const parulCatalog = await ok<Catalog>(world.parul, '/api/v1/legacy-release-rules/verification/catalog');
    assert.equal(ownerCleared.hasExistingPlan, false);
    assert.equal(parulKept.hasExistingPlan, true);
    assert.deepEqual(parulCatalog.items.find((item) => item.subjectId === world.kotakId)?.recipients.map((row) => row.memberId), [world.ownerProfileId]);
    assert.equal((await prisma.financialAsset.findUnique({ where: { id: world.axisId } }))?.assetName, 'Axis Bank');
    assert.equal((await prisma.financialAsset.findUnique({ where: { id: world.kotakId } }))?.assetName, 'Kotak Bank');
  });
});

async function setup() {
  const owner = await register('Gaurav Plan');
  const parulPhone = nextPhone();
  const otherPhone = nextPhone();
  const parulProfile = await ok<Member>(owner, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName: 'Parul Plan', relationship: 'SPOUSE', mobile: parulPhone }) });
  const otherProfile = await ok<Member>(owner, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName: 'Other Helper', relationship: 'SIBLING', mobile: otherPhone }) });
  const parul = await register('Parul Plan', parulPhone);
  await register('Other Helper', otherPhone);
  const family = await ok<{ id: string }>(owner, '/api/v1/families/current');
  const members = await ok<Member[]>(owner, '/api/v1/families/members');
  const ownerProfile = members.find((member) => member.userId === owner.user.id);
  assert.ok(ownerProfile);
  const axis = await ok<{ id: string }>(owner, '/api/v1/financial-assets', { method: 'POST', body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Axis Bank', visibility: 'PRIVATE' }) });
  const kotak = await ok<{ id: string }>(parul, '/api/v1/financial-assets', { method: 'POST', body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Kotak Bank', visibility: 'PRIVATE' }) });
  const insurance = await ok<{ id: string }>(parul, '/api/v1/documents', { method: 'POST', body: JSON.stringify({ fileName: 'Parul insurance.pdf', documentType: 'INSURANCE', visibility: 'PRIVATE', storageUrl: 'https://files.example/parul-insurance.pdf' }) });
  const ownerNote = await ok<{ id: string }>(owner, '/api/v1/confidential-instructions', { method: 'POST', body: JSON.stringify({ instructionTitle: 'Axis papers', instructionCategory: 'BANKING', instructionText: 'Ask the adviser.', releaseTrigger: 'MANUAL' }) });
  return {
    owner,
    parul,
    familyId: family.id,
    ownerProfileId: ownerProfile.id,
    parulProfileId: parulProfile.id,
    otherProfileId: otherProfile.id,
    axisId: axis.id,
    kotakId: kotak.id,
    insuranceId: insurance.id,
    ownerNoteId: ownerNote.id,
  };
}

async function seesAsset(auth: Auth, id: string) {
  const listed = await ok<{ id: string }[]>(auth, '/api/v1/financial-assets');
  return listed.some((asset) => asset.id === id);
}

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }) });
}

function nextPhone() {
  phones += 1;
  return `9${String(Date.now()).slice(-8)}${phones % 10}`;
}

async function ok<T>(auth: Auth | null, path: string, init?: RequestInit): Promise<T> {
  const response = await call(auth, path, init);
  assert.equal(response.status < 300, true, `${init?.method ?? 'GET'} ${path} -> ${response.status} ${JSON.stringify(response.body)}`);
  return response.body as T;
}

async function call(auth: Auth | null, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (auth) headers.set('authorization', `Bearer ${auth.accessToken}`);
  if (init.body) headers.set('content-type', 'application/json');
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) as unknown : null };
}
