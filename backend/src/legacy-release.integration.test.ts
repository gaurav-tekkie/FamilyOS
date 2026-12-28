import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { cancelVerification, confirmOwnerCheckIn, evaluateLegacyReleases, respondToRequest } from './modules/legacy/legacy-release.service.js';
import { activateLegacyPlan } from './test/legacy-activate.js';
import { applyTestMigrations } from './test/migrate.js';
import { simulateConfirmedOwnerContact } from './test/owner-contact.js';

const password = 'password1';
const day = 24 * 60 * 60 * 1000;
const phrase = 'orchid-vault-phrase';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string } };
type Member = { id: string; userId: string | null };
type Doc = { id: string; fileName: string };
type Asset = { id: string; assetName: string };
type Note = { id: string; instructionText: string | null; instructionTitle: string };
type Citation = { title: string; detail: string | null; entityId: string };

before(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl?.endsWith('/familyos_test')) throw new Error('Refusing to test against a non-test database');
  const admin = new URL(databaseUrl);
  admin.pathname = '/postgres';
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', ['familyos_test']);
  if (existing.rowCount === 0) await client.query('CREATE DATABASE familyos_test');
  await client.end();
  const testDb = new pg.Client({ connectionString: databaseUrl });
  await testDb.connect();
  await testDb.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
  await testDb.end();
  applyTestMigrations();
  const constrained = new pg.Client({ connectionString: databaseUrl });
  await constrained.connect();
  await constrained.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_family_memberships_one_owner
    ON family_memberships (family_id)
    WHERE role = 'OWNER'
  `);
  await constrained.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_legacy_verification_one_open_case
    ON legacy_verification_cases (rule_id)
    WHERE state IN ('GRACE_PERIOD', 'AWAITING_HELPER_APPROVAL', 'FINAL_NOTICE', 'ON_HOLD')
  `);
  await constrained.end();
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  if (!server) return;
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe('verified legacy release', () => {
  it('starts verification after a missed check-in and releases nothing', async () => {
    const world = await setup();
    await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
    assert.equal((await latestCase(world.familyId))?.state, 'GRACE_PERIOD');
    assert.equal(await grantCount(world.familyId), 0);
    assert.equal(await seesDocument(world.parul, world.documentId), false);
  });

  it('cancels verification when the owner checks in during the grace period', async () => {
    const world = await setup();
    await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
    await confirmOwnerCheckIn(world.familyId, world.owner.user.id, password, new Date(world.missed.getTime() + 60_000));
    assert.equal((await latestCase(world.familyId))?.state, 'CANCELLED');
    assert.equal(await grantCount(world.familyId), 0);
    await evaluateLegacyReleases(new Date(world.missed.getTime() + 30 * day), { enabled: true, familyId: world.familyId });
    assert.equal(await grantCount(world.familyId), 0);
  });

  it('does not release when only one of two helpers approves', async () => {
    const world = await setup();
    await reachHelpers(world);
    await approve(world, world.parul.user.id, world.afterGrace);
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    assert.equal((await latestCase(world.familyId))?.state, 'AWAITING_HELPER_APPROVAL');
    assert.equal(await grantCount(world.familyId), 0);
  });

  it('releases only designated items to selected recipients after every wait', async () => {
    const world = await setup();
    await releaseFully(world);
    assert.equal((await latestCase(world.familyId))?.state, 'RELEASED');
    assert.equal(await seesDocument(world.parul, world.documentId), true);
    assert.equal(await seesDocument(world.stranger, world.documentId), false);
    assert.equal(await seesAsset(world.parul, world.privateAssetId), false);
    const parulNote = await ok<Note>(world.parul, `/api/v1/confidential-instructions/${world.noteId}`);
    assert.equal(parulNote.instructionText?.includes(phrase), true);
    assert.equal((await call(world.stranger, `/api/v1/confidential-instructions/${world.noteId}`)).status, 404);
    assert.equal((await call(world.stranger, `/api/v1/documents/${world.documentId}/download`)).status, 404);
    const hidden = await ok<{ citations: Citation[] }>(world.stranger, '/api/v1/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ query: phrase }),
    });
    assert.equal(hidden.citations.some((citation) => `${citation.title} ${citation.detail ?? ''}`.includes(phrase)), false);
    const shown = await ok<{ citations: Citation[] }>(world.parul, '/api/v1/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ query: phrase }),
    });
    assert.equal(shown.citations.some((citation) => citation.entityId === world.noteId), true);
  });

  it('releases once when the worker runs twice', async () => {
    const world = await setup();
    await releaseFully(world);
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    assert.equal(await grantCount(world.familyId), 2);
    const notices = await prisma.notification.count({
      where: { familyId: world.familyId, userId: world.parul.user.id, message: 'An item prepared for you in Legacy is now available. Sign in to view it.' },
    });
    assert.equal(notices, 1);
  });

  it('invalidates approvals when the owner cancels', async () => {
    const world = await setup();
    await reachHelpers(world);
    await cancelVerification(world.familyId, world.owner.user.id, password, world.afterGrace);
    assert.equal((await latestCase(world.familyId))?.state, 'CANCELLED');
    const pending = await prisma.legacyVerificationRequest.count({ where: { case: { familyId: world.familyId }, status: 'PENDING' } });
    assert.equal(pending, 0);
    assert.equal(await grantCount(world.familyId), 0);
  });

  it('does not restore a released grant after the recipient leaves and rejoins', async () => {
    const world = await setup();
    await releaseFully(world);
    assert.equal(await seesDocument(world.parul, world.documentId), true);
    await ok(world.parul, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const invite = await ok<{ joinUrl: string }>(world.owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) });
    const token = invite.joinUrl.split('/').pop() ?? '';
    await ok(world.parul, '/api/v1/families/invitations/accept', { method: 'POST', body: JSON.stringify({ token, choice: 'restore' }) });
    assert.equal(await seesDocument(world.parul, world.documentId), false);
    const active = await prisma.legacyReleaseGrant.count({ where: { familyId: world.familyId, recipientUserId: world.parul.user.id, revokedAt: null } });
    assert.equal(active, 0);
  });

  it('rejects an approval after the request expires', async () => {
    const world = await setup();
    await reachHelpers(world);
    await prisma.legacyVerificationRequest.updateMany({
      where: { helperUserId: world.parul.user.id, case: { familyId: world.familyId } },
      data: { expiresAt: new Date(world.afterGrace.getTime() - day) },
    });
    const id = await requestId(world.familyId, world.parul.user.id);
    await assert.rejects(
      () => respondToRequest(world.familyId, world.parul.user.id, id, 'APPROVE', password, world.afterGrace),
      (error: unknown) => error instanceof Error && /expired/i.test(error.message),
    );
    assert.equal(await grantCount(world.familyId), 0);
  });

  it('does not leave grants behind when a check-in races the release', async () => {
    const world = await setup();
    await reachHelpers(world);
    await approve(world, world.parul.user.id, world.afterGrace);
    await approve(world, world.other.user.id, world.afterGrace);
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    await simulateConfirmedOwnerContact(world.familyId, 'FINAL_OWNER');
    await Promise.all([
      confirmOwnerCheckIn(world.familyId, world.owner.user.id, password, world.afterFinal),
      evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId }),
    ]);
    const current = await latestCase(world.familyId);
    const grants = await grantCount(world.familyId);
    assert.ok(current?.state === 'CANCELLED' || current?.state === 'RELEASED');
    if (current?.state === 'CANCELLED') assert.equal(grants, 0);
    if (current?.state === 'RELEASED') assert.equal(grants, 2);
  });

  it('keeps a grace-period case in place across a later evaluation', async () => {
    const world = await setup();
    await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
    const first = await latestCase(world.familyId);
    await evaluateLegacyReleases(new Date(world.missed.getTime() + 60_000), { enabled: true, familyId: world.familyId });
    const second = await latestCase(world.familyId);
    assert.equal(second?.id, first?.id);
    assert.equal(second?.state, 'GRACE_PERIOD');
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
  privateAssetId: string;
  noteId: string;
  start: Date;
  missed: Date;
  afterGrace: Date;
  afterFinal: Date;
};

async function setup(): Promise<World> {
  const owner = await register('Legacy Owner');
  const parulPhone = nextPhone();
  const otherPhone = nextPhone();
  const strangerPhone = nextPhone();
  const parulProfile = await addMember(owner, 'Parul Helper', 'SPOUSE', parulPhone);
  const otherProfile = await addMember(owner, 'Other Helper', 'SIBLING', otherPhone);
  const strangerProfile = await addMember(owner, 'Other Relative', 'PARENT', strangerPhone);
  const parul = await register('Parul Helper', parulPhone);
  const other = await register('Other Helper', otherPhone);
  const stranger = await register('Other Relative', strangerPhone);
  await ok(owner, `/api/v1/families/members/${parulProfile.id}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: true, accessLevel: 0 }) });
  await ok(owner, `/api/v1/families/members/${otherProfile.id}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: true, accessLevel: 0 }) });
  await ok(owner, `/api/v1/families/members/${strangerProfile.id}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: false, accessLevel: 0 }) });
  const family = await ok<{ id: string }>(owner, '/api/v1/families/current');
  const document = await ok<Doc>(owner, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName: 'Term insurance.pdf', documentType: 'INSURANCE', visibility: 'PRIVATE', storageUrl: 'https://files.example/term.pdf' }),
  });
  const privateAsset = await ok<Asset>(owner, '/api/v1/financial-assets', {
    method: 'POST',
    body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Private SBI', visibility: 'PRIVATE' }),
  });
  const note = await ok<Note>(owner, '/api/v1/confidential-instructions', {
    method: 'POST',
    body: JSON.stringify({
      instructionTitle: 'Term insurance instructions',
      instructionCategory: 'INSURANCE',
      instructionText: `Keep the ${phrase} with Parul only.`,
      releaseTrigger: 'INACTIVITY',
    }),
  });
  await ok(owner, '/api/v1/legacy-release-rules/verification/recipients', {
    method: 'PUT',
    body: JSON.stringify({ subjectType: 'DOCUMENT', subjectId: document.id, memberIds: [parulProfile.id], password }),
  });
  await ok(owner, '/api/v1/legacy-release-rules/verification/recipients', {
    method: 'PUT',
    body: JSON.stringify({ subjectType: 'CONFIDENTIAL', subjectId: note.id, memberIds: [parulProfile.id], password }),
  });
  await ok(owner, '/api/v1/legacy-release-rules', {
    method: 'POST',
    body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: true, status: 'ACTIVE' }),
  });
  await activateLegacyPlan(base, owner, password);
  const start = new Date('2026-01-01T00:00:00.000Z');
  await prisma.legacyReleaseRule.updateMany({ where: { familyId: family.id, ownerUserId: owner.user.id }, data: { lastOwnerCheckInAt: start } });
  const missed = new Date(start.getTime() + 10 * day + 60_000);
  const afterGrace = new Date(missed.getTime() + 72 * 60 * 60 * 1000 + 60_000);
  const afterFinal = new Date(afterGrace.getTime() + 48 * 60 * 60 * 1000 + 60_000);
  return { owner, parul, other, stranger, familyId: family.id, documentId: document.id, privateAssetId: privateAsset.id, noteId: note.id, start, missed, afterGrace, afterFinal };
}

async function reachHelpers(world: World): Promise<void> {
  await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
  await simulateConfirmedOwnerContact(world.familyId, 'GRACE_OWNER');
  await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
  assert.equal((await latestCase(world.familyId))?.state, 'AWAITING_HELPER_APPROVAL');
}

async function approve(world: World, userId: string, now: Date): Promise<void> {
  await respondToRequest(world.familyId, userId, await requestId(world.familyId, userId), 'APPROVE', password, now);
}

async function releaseFully(world: World): Promise<void> {
  await reachHelpers(world);
  await approve(world, world.parul.user.id, world.afterGrace);
  await approve(world, world.other.user.id, world.afterGrace);
  await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
  assert.equal((await latestCase(world.familyId))?.state, 'FINAL_NOTICE');
  assert.equal(await grantCount(world.familyId), 0);
  await simulateConfirmedOwnerContact(world.familyId, 'FINAL_OWNER');
  await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
}

async function latestCase(familyId: string) {
  return prisma.legacyVerificationCase.findFirst({ where: { familyId }, orderBy: { createdAt: 'desc' } });
}

async function grantCount(familyId: string): Promise<number> {
  return prisma.legacyReleaseGrant.count({ where: { familyId, revokedAt: null } });
}

async function requestId(familyId: string, userId: string): Promise<string> {
  const request = await prisma.legacyVerificationRequest.findFirst({ where: { helperUserId: userId, case: { familyId } }, orderBy: { createdAt: 'desc' } });
  assert.ok(request);
  return request.id;
}

async function seesDocument(auth: Auth, id: string): Promise<boolean> {
  const listed = await ok<Doc[]>(auth, '/api/v1/documents');
  return listed.some((document) => document.id === id);
}

async function seesAsset(auth: Auth, id: string): Promise<boolean> {
  const listed = await ok<Asset[]>(auth, '/api/v1/financial-assets');
  return listed.some((asset) => asset.id === id);
}

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }) });
}

async function addMember(auth: Auth, fullName: string, relationship: string, mobile: string): Promise<Member> {
  return ok<Member>(auth, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName, relationship, mobile }) });
}

function nextPhone(): string {
  phones += 1;
  return `7${String(Date.now()).slice(-8)}${phones % 10}`;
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
