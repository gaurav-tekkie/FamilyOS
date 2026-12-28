import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { legacyAutomationEnabled } from './modules/legacy/legacy-release.service.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string } };
type Member = { id: string };
type Catalog = {
  items: { subjectType: string; subjectId: string; title: string; category?: string; attachedCount?: number; note: string | null; recipients: { memberId: string }[] }[];
  unavailableItems?: { title: string; reason: string }[];
};
type Setup = {
  currentStep: number;
  confirmedAt: string | null;
  hasExistingPlan: boolean;
  exclusions: { subjectId: string }[];
  completeness: { eligibleCount: number; preparedCount: number; remainingCount: number; remaining: { title: string; subjectId: string }[] };
};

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

describe('legacy plan setup', () => {
  it('starts a first-time owner with no plan and no access', async () => {
    const world = await setup();
    const status = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup');
    assert.equal(status.hasExistingPlan, false);
    assert.equal(status.confirmedAt, null);
    assert.equal(status.completeness.preparedCount, 0);
    assert.equal(await sees(world.parul, world.documentId), false);
    assert.equal(legacyAutomationEnabled(), false);
  });

  it('lists owned records once and does not duplicate an attached file', async () => {
    const world = await setup();
    const catalog = await ok<Catalog>(world.owner, '/api/v1/legacy-release-rules/verification/catalog');
    assert.equal(catalog.items.some((item) => item.subjectId === world.documentId), true);
    assert.equal(catalog.items.some((item) => item.subjectId === world.accountId && (item.attachedCount ?? 0) === 1), true);
    assert.equal(catalog.items.filter((item) => item.title === 'Axis statement.pdf').length, 0);
    assert.equal(catalog.items.find((item) => item.subjectId === world.accountId)?.note, 'Includes its attached file');
    assert.equal(await sees(world.parul, world.fileId), false);
  });

  it('saves recipients without granting access and keeps a one-helper plan prepared', async () => {
    const world = await setup();
    await ok(world.owner, `/api/v1/families/members/${world.parulProfileId}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: true, accessLevel: 0 }) });
    await ok(world.owner, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'DOCUMENT', subjectId: world.documentId, memberIds: [world.parulProfileId], password }),
    });
    const secret = await ok<{ id: string; instructionText: string | null }>(world.owner, '/api/v1/confidential-instructions', {
      method: 'POST',
      body: JSON.stringify({ instructionTitle: 'Where the papers are', instructionCategory: 'FAMILY', instructionText: 'Ask the adviser, not a password.', releaseTrigger: 'INACTIVITY' }),
    });
    assert.equal((await call(world.parul, `/api/v1/confidential-instructions/${secret.id}`)).status, 404);
    const status = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup');
    assert.equal(status.hasExistingPlan, true);
    assert.equal(status.completeness.preparedCount, 1);
    assert.equal(await sees(world.parul, world.documentId), false);
    const verification = await ok<{ eligibleHelperCount: number; automaticReleaseActive: boolean; helperPlanStatus: string }>(world.owner, '/api/v1/legacy-release-rules/verification');
    assert.equal(verification.eligibleHelperCount, 1);
    assert.equal(verification.helperPlanStatus, 'Prepared');
    assert.equal(verification.automaticReleaseActive, false);
  });

  it('does not treat two helpers as an automatic release', async () => {
    const world = await setup();
    await ok(world.owner, `/api/v1/families/members/${world.parulProfileId}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: true, accessLevel: 0 }) });
    await ok(world.owner, `/api/v1/families/members/${world.otherProfileId}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: true, accessLevel: 0 }) });
    const verification = await ok<{ eligibleHelperCount: number; automaticReleaseActive: boolean }>(world.owner, '/api/v1/legacy-release-rules/verification');
    assert.equal(verification.eligibleHelperCount, 2);
    assert.equal(verification.automaticReleaseActive, false);
    assert.equal(await sees(world.parul, world.documentId), false);
  });

  it('identifies unprepared items and remembers a keep-private choice', async () => {
    const world = await setup();
    await ok(world.owner, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'DOCUMENT', subjectId: world.documentId, memberIds: [world.parulProfileId], password }),
    });
    const before = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup');
    assert.equal(before.completeness.eligibleCount, 3);
    assert.equal(before.completeness.preparedCount, 1);
    assert.equal(before.completeness.remaining.some((item) => item.subjectId === world.accountId), true);
    const after = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup/exclusions', {
      method: 'PUT',
      body: JSON.stringify({ items: [{ subjectType: 'ASSET', subjectId: world.accountId }] }),
    });
    assert.equal(after.exclusions.some((item) => item.subjectId === world.accountId), true);
    assert.equal(after.completeness.remaining.some((item) => item.subjectId === world.accountId), false);
    assert.equal(after.completeness.remaining.some((item) => item.subjectId === world.noteId), true);
    assert.equal(await sees(world.parul, world.accountId), false);
  });

  it('keeps finish-for-now items visible and preserves a saved draft', async () => {
    const world = await setup();
    const saved = await ok<{ currentStep: number }>(world.owner, '/api/v1/legacy-release-rules/setup', {
      method: 'PUT',
      body: JSON.stringify({ currentStep: 4, selectedItems: [{ subjectType: 'DOCUMENT', subjectId: world.documentId }] }),
    });
    assert.equal(saved.currentStep, 4);
    const again = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup');
    assert.equal(again.currentStep, 4);
    assert.equal(again.confirmedAt, null);
    assert.equal(again.completeness.remainingCount, 3);
    assert.equal(await grantCount(world.familyId), 0);
    const confirmed = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
    assert.ok(confirmed.confirmedAt);
    assert.equal(confirmed.hasExistingPlan, true);
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await sees(world.parul, world.documentId), false);
  });

  it('accepts this device confirmation for saving and deleting a plan', async () => {
    const world = await setup();
    const enabled = await ok<{ deviceToken: string }>(world.owner, '/api/v1/auth/device-login/enable', { method: 'POST', body: JSON.stringify({}) });
    assert.equal((await call(world.owner, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({}) })).status, 400);
    assert.equal((await call(world.owner, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ deviceToken: 'not-this-device' }) })).status, 401);
    assert.equal((await call(world.parul, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ deviceToken: enabled.deviceToken }) })).status, 401);
    const confirmed = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ deviceToken: enabled.deviceToken }) });
    assert.ok(confirmed.confirmedAt);
    assert.equal(await sees(world.parul, world.documentId), false);
    assert.equal((await call(world.owner, '/api/v1/legacy-release-rules/setup/activate', { method: 'POST', body: JSON.stringify({ deviceToken: 'not-this-device' }) })).status, 401);
    assert.equal((await call(world.owner, '/api/v1/legacy-release-rules/setup/activate', { method: 'POST', body: JSON.stringify({ deviceToken: enabled.deviceToken }) })).status, 409);
    assert.equal(await sees(world.parul, world.documentId), false);
    const stillSignedIn = await ok<{ user: { id: string } }>(null, '/api/v1/auth/device-login', { method: 'POST', body: JSON.stringify({ deviceToken: enabled.deviceToken }) });
    assert.equal(stillSignedIn.user.id, world.owner.user.id);
    const cleared = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup/delete', { method: 'POST', body: JSON.stringify({ deviceToken: enabled.deviceToken }) });
    assert.equal(cleared.hasExistingPlan, false);
  });

  it('deletes a saved plan and leaves the records in place', async () => {
    const world = await setup();
    await ok(world.owner, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'CONFIDENTIAL', subjectId: world.noteId, memberIds: [world.parulProfileId], password }),
    });
    const confirmed = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
    assert.ok(confirmed.confirmedAt);
    const note = await ok<{ id: string; instructionText: string | null }>(world.owner, `/api/v1/confidential-instructions/${world.noteId}`);
    assert.equal(note.instructionText, 'Call the adviser.');
    assert.equal((await call(world.parul, '/api/v1/legacy-release-rules/setup/delete', { method: 'POST', body: JSON.stringify({ password }) })).status, 409);
    assert.equal((await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup')).hasExistingPlan, true);
    assert.equal((await call(world.owner, '/api/v1/legacy-release-rules/setup/delete', { method: 'POST', body: JSON.stringify({ password: 'wrong-password' }) })).status, 401);
    const cleared = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup/delete', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    assert.equal(cleared.confirmedAt, null);
    assert.equal(cleared.hasExistingPlan, false);
    assert.equal(cleared.completeness.preparedCount, 0);
    const stillThere = await ok<{ instructionText: string | null }>(world.owner, `/api/v1/confidential-instructions/${world.noteId}`);
    assert.equal(stillThere.instructionText, 'Call the adviser.');
    const again = await ok<Setup>(world.owner, '/api/v1/legacy-release-rules/setup/confirm', { method: 'POST', body: JSON.stringify({ password }) });
    assert.ok(again.confirmedAt);
    assert.equal(again.hasExistingPlan, true);
  });

  it('prepares a household record without changing its everyday sharing', async () => {
    const world = await setup();
    const shared = await ok<{ id: string }>(world.owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Household.pdf', documentType: 'OTHER', visibility: 'HOUSEHOLD', storageUrl: 'https://files.example/shared.pdf' }),
    });
    const catalog = await ok<Catalog>(world.owner, '/api/v1/legacy-release-rules/verification/catalog');
    assert.equal(catalog.items.some((item) => item.subjectId === shared.id), true);
    await ok(world.owner, '/api/v1/legacy-release-rules/setup', {
      method: 'PUT',
      body: JSON.stringify({ currentStep: 2, selectedItems: [{ subjectType: 'DOCUMENT', subjectId: shared.id }] }),
    });
    await ok(world.owner, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'DOCUMENT', subjectId: shared.id, memberIds: [world.parulProfileId], password }),
    });
    assert.equal((await prisma.document.findUnique({ where: { id: shared.id } }))?.visibility, 'HOUSEHOLD');
    assert.equal(await sees(world.parul, shared.id), true);
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await sees(world.parul, world.documentId), false);
  });
});

async function setup() {
  const owner = await register('Setup Owner');
  const parulPhone = nextPhone();
  const otherPhone = nextPhone();
  const parulProfile = await ok<Member>(owner, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName: 'Parul Helper', relationship: 'SPOUSE', mobile: parulPhone }) });
  const otherProfile = await ok<Member>(owner, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName: 'Other Helper', relationship: 'SIBLING', mobile: otherPhone }) });
  const parul = await register('Parul Helper', parulPhone);
  await register('Other Helper', otherPhone);
  const family = await ok<{ id: string }>(owner, '/api/v1/families/current');
  const document = await ok<{ id: string }>(owner, '/api/v1/documents', { method: 'POST', body: JSON.stringify({ fileName: 'Term insurance.pdf', documentType: 'INSURANCE', visibility: 'PRIVATE', storageUrl: 'https://files.example/term.pdf' }) });
  const account = await ok<{ id: string }>(owner, '/api/v1/financial-assets', { method: 'POST', body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Axis Bank', visibility: 'PRIVATE' }) });
  const file = await ok<{ id: string }>(owner, '/api/v1/documents', { method: 'POST', body: JSON.stringify({ fileName: 'Axis statement.pdf', documentType: 'BANKING', visibility: 'PRIVATE', storageUrl: 'https://files.example/axis.pdf', assetId: account.id }) });
  const note = await ok<{ id: string }>(owner, '/api/v1/confidential-instructions', { method: 'POST', body: JSON.stringify({ instructionTitle: 'Family note', instructionCategory: 'FAMILY', instructionText: 'Call the adviser.', releaseTrigger: 'MANUAL' }) });
  return { owner, parul, familyId: family.id, documentId: document.id, accountId: account.id, fileId: file.id, noteId: note.id, parulProfileId: parulProfile.id, otherProfileId: otherProfile.id };
}

async function grantCount(familyId: string) {
  return prisma.legacyReleaseGrant.count({ where: { familyId, revokedAt: null } });
}

async function sees(auth: Auth, id: string) {
  const listed = await ok<{ id: string }[]>(auth, '/api/v1/documents');
  return listed.some((document) => document.id === id);
}

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }) });
}

function nextPhone() {
  phones += 1;
  return `3${String(Date.now()).slice(-8)}${phones % 10}`;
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
