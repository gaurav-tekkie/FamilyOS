import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { evaluateLegacyReleases, respondToRequest } from './modules/legacy/legacy-release.service.js';
import { activateLegacyPlan } from './test/legacy-activate.js';
import { applyTestMigrations } from './test/migrate.js';
import { simulateConfirmedOwnerContact } from './test/owner-contact.js';

const password = 'password1';
const day = 24 * 60 * 60 * 1000;
const phrase = 'cedar-note-phrase';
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

describe('legacy recipient management', () => {
  it('saves recipients for several items with one password and grants nothing', async () => {
    const world = await setup();
    const before = await prisma.legacyItemRecipient.count({ where: { familyId: world.familyId } });
    const wrong = await call(world.owner, '/api/v1/legacy-release-rules/verification/recipients/batch', {
      method: 'PUT',
      body: JSON.stringify({
        password: 'not-the-password',
        items: [
          { subjectType: 'DOCUMENT', subjectId: world.documentId, memberIds: [world.parulProfileId] },
          { subjectType: 'CONFIDENTIAL', subjectId: world.noteId, memberIds: [world.strangerProfileId] },
        ],
      }),
    });
    assert.equal(wrong.status, 401);
    assert.equal(await prisma.legacyItemRecipient.count({ where: { familyId: world.familyId } }), before);
    await ok(world.owner, '/api/v1/legacy-release-rules/verification/recipients/batch', {
      method: 'PUT',
      body: JSON.stringify({
        password,
        items: [
          { subjectType: 'DOCUMENT', subjectId: world.documentId, memberIds: [world.parulProfileId] },
          { subjectType: 'CONFIDENTIAL', subjectId: world.noteId, memberIds: [world.strangerProfileId] },
        ],
      }),
    });
    const rows = await prisma.legacyItemRecipient.findMany({ where: { familyId: world.familyId, subjectId: { in: [world.documentId, world.noteId] } } });
    assert.equal(rows.length, 2);
    assert.equal(await sees(world.parul, world.documentId), false);
    assert.equal((await call(world.stranger, `/api/v1/confidential-instructions/${world.noteId}`)).status, 404);
  });

  it('saves one recipient without granting access, and collapses duplicates', async () => {
    const world = await setup();
    await save(world.owner, 'DOCUMENT', world.documentId, [world.parulProfileId, world.parulProfileId]);
    const rows = await prisma.legacyItemRecipient.findMany({ where: { subjectId: world.documentId } });
    assert.equal(rows.length, 1);
    assert.equal((await prisma.document.findUnique({ where: { id: world.documentId } }))?.visibility, 'PRIVATE');
    assert.equal(await sees(world.parul, world.documentId), false);
    const catalog = await ok<{ people: { name: string; eligible: boolean }[] }>(world.owner, '/api/v1/legacy-release-rules/verification/catalog');
    assert.equal(catalog.people.some((person) => person.name === 'Child Recipient' && person.eligible), false);
  });

  it('keeps one recipient list for an account and the file kept on it', async () => {
    const world = await setup();
    const account = await ok<{ id: string }>(world.owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Axis account', visibility: 'PRIVATE' }),
    });
    const file = await ok<{ id: string }>(world.owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Axis statement.pdf', documentType: 'BANKING', visibility: 'PRIVATE', storageUrl: 'https://files.example/axis.pdf', assetId: account.id }),
    });
    await save(world.owner, 'ASSET', account.id, [world.parulProfileId]);
    const rows = await prisma.legacyItemRecipient.findMany({ where: { familyId: world.familyId, subjectId: { in: [account.id, file.id] } } });
    assert.deepEqual(rows.map((row) => `${row.subjectType}:${row.subjectId}`), [`ASSET:${account.id}`]);
    assert.equal((await prisma.document.findUnique({ where: { id: file.id } }))?.visibility, 'PRIVATE');
    assert.equal((await prisma.financialAsset.findUnique({ where: { id: account.id } }))?.visibility, 'PRIVATE');
    const catalog = await ok<{ items: { subjectType: string; subjectId: string; note: string | null }[] }>(world.owner, '/api/v1/legacy-release-rules/verification/catalog');
    assert.equal(catalog.items.some((item) => item.subjectId === file.id), false);
    assert.equal(catalog.items.find((item) => item.subjectId === account.id)?.note, 'Includes its attached file');
    assert.equal(await sees(world.parul, file.id), false);
  });

  it('ignores an old grant stored on a file that belongs to an account', async () => {
    const world = await setup();
    const account = await ok<{ id: string }>(world.owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Axis account', visibility: 'PRIVATE' }),
    });
    const file = await ok<{ id: string }>(world.owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'axis-cedar-statement.pdf', documentType: 'BANKING', visibility: 'PRIVATE', storageUrl: 'https://files.example/axis.pdf', assetId: account.id }),
    });
    await prisma.document.update({ where: { id: file.id }, data: { visibility: 'LEGACY' } });
    const rule = await ok<{ id: string }>(world.owner, '/api/v1/legacy-release-rules', {
      method: 'POST',
      body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: true, status: 'ACTIVE' }),
    });
    await prisma.legacyItemRecipient.create({
      data: { familyId: world.familyId, subjectType: 'DOCUMENT', subjectId: file.id, memberId: world.parulProfileId, createdByUserId: world.owner.user.id },
    });
    const legacyCase = await prisma.legacyVerificationCase.create({
      data: {
        familyId: world.familyId,
        ruleId: rule.id,
        state: 'RELEASED',
        checkInSnapshot: new Date('2026-02-01T00:00:00.000Z'),
        overdueAt: new Date('2026-02-11T00:00:00.000Z'),
        graceEndsAt: new Date('2026-02-14T00:00:00.000Z'),
        requiredApprovals: 2,
        releasedAt: new Date('2026-02-16T00:00:00.000Z'),
      },
    });
    await prisma.legacyReleaseGrant.create({
      data: {
        caseId: legacyCase.id,
        familyId: world.familyId,
        subjectType: 'DOCUMENT',
        subjectId: file.id,
        recipientMemberId: world.parulProfileId,
        recipientUserId: world.parul.user.id,
      },
    });
    assert.equal((await call(world.parul, `/api/v1/documents/${file.id}`)).status, 404);
    assert.equal((await call(world.parul, `/api/v1/documents/${file.id}/download`)).status, 404);
    assert.equal((await call(world.parul, `/api/v1/financial-assets/${account.id}`)).status, 404);
    const hidden = await ok<{ citations: { entityId: string; title: string }[] }>(world.parul, '/api/v1/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ query: 'axis-cedar-statement' }),
    });
    assert.equal(hidden.citations.some((citation) => citation.entityId === file.id || citation.title.includes('axis-cedar-statement')), false);
    await prisma.legacyReleaseGrant.create({
      data: {
        caseId: legacyCase.id,
        familyId: world.familyId,
        subjectType: 'ASSET',
        subjectId: account.id,
        recipientMemberId: world.parulProfileId,
        recipientUserId: world.parul.user.id,
      },
    });
    assert.equal((await call(world.parul, `/api/v1/financial-assets/${account.id}`)).status, 200);
    assert.equal((await call(world.parul, `/api/v1/documents/${file.id}`)).status, 200);
    const rows = await prisma.legacyItemRecipient.count({ where: { subjectType: 'DOCUMENT', subjectId: file.id } });
    assert.equal(rows, 1);
  });

  it('saves two recipients and removes only the one that was cleared', async () => {
    const world = await setup();
    await save(world.owner, 'DOCUMENT', world.documentId, [world.parulProfileId, world.strangerProfileId]);
    assert.equal(await sees(world.parul, world.documentId), false);
    assert.equal(await sees(world.stranger, world.documentId), false);
    await save(world.owner, 'DOCUMENT', world.documentId, [world.parulProfileId]);
    const rows = await prisma.legacyItemRecipient.findMany({ where: { subjectId: world.documentId } });
    assert.deepEqual(rows.map((row) => row.memberId), [world.parulProfileId]);
  });

  it('does not save recipients when the owner never confirms', async () => {
    const world = await setup();
    const rows = await prisma.legacyItemRecipient.count({ where: { subjectId: world.documentId } });
    assert.equal(rows, 0);
    assert.equal((await prisma.document.findUnique({ where: { id: world.documentId } }))?.visibility, 'PRIVATE');
  });

  it('keeps the earlier recipient list for a check that has already started', async () => {
    const world = await setup();
    await save(world.owner, 'DOCUMENT', world.documentId, [world.parulProfileId]);
    await arm(world);
    await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
    await simulateConfirmedOwnerContact(world.familyId, 'GRACE_OWNER');
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    await save(world.owner, 'DOCUMENT', world.documentId, [world.strangerProfileId]);
    await approve(world, world.parul.user.id, world.afterGrace);
    await approve(world, world.other.user.id, world.afterGrace);
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    await simulateConfirmedOwnerContact(world.familyId, 'FINAL_OWNER');
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    assert.equal(await sees(world.parul, world.documentId), true);
    assert.equal(await sees(world.stranger, world.documentId), false);
    assert.equal(await sees(world.other, world.documentId), false);
  });

  it('releases a secure note only to the named recipient', async () => {
    const world = await setup();
    await save(world.owner, 'CONFIDENTIAL', world.noteId, [world.parulProfileId]);
    assert.equal((await call(world.parul, `/api/v1/confidential-instructions/${world.noteId}`)).status, 404);
    await arm(world);
    await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
    await simulateConfirmedOwnerContact(world.familyId, 'GRACE_OWNER');
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    await approve(world, world.parul.user.id, world.afterGrace);
    await approve(world, world.other.user.id, world.afterGrace);
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    await simulateConfirmedOwnerContact(world.familyId, 'FINAL_OWNER');
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    const note = await ok<{ instructionText: string | null }>(world.parul, `/api/v1/confidential-instructions/${world.noteId}`);
    assert.equal(note.instructionText?.includes(phrase), true);
    assert.equal((await call(world.stranger, `/api/v1/confidential-instructions/${world.noteId}`)).status, 404);
    assert.equal((await call(world.other, `/api/v1/documents/${world.documentId}/download`)).status, 404);
    const hidden = await ok<{ citations: { title: string; detail: string | null; entityId: string }[] }>(world.stranger, '/api/v1/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ query: phrase }),
    });
    assert.equal(hidden.citations.some((citation) => citation.entityId === world.noteId || `${citation.title} ${citation.detail ?? ''}`.includes(phrase)), false);
    const events = await prisma.legacyReleaseEvent.count({ where: { familyId: world.familyId, eventType: 'RELEASED' } });
    assert.equal(events > 0, true);
    await ok(world.parul, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const invite = await ok<{ joinUrl: string }>(world.owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) });
    await ok(world.parul, '/api/v1/families/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token: invite.joinUrl.split('/').pop(), choice: 'restore' }),
    });
    assert.equal((await call(world.parul, `/api/v1/confidential-instructions/${world.noteId}`)).status, 404);
  });

  it('does not grant access when recipients change after a completed release', async () => {
    const world = await setup();
    await save(world.owner, 'DOCUMENT', world.documentId, [world.parulProfileId]);
    await arm(world);
    await evaluateLegacyReleases(world.missed, { enabled: true, familyId: world.familyId });
    await simulateConfirmedOwnerContact(world.familyId, 'GRACE_OWNER');
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    await approve(world, world.parul.user.id, world.afterGrace);
    await approve(world, world.other.user.id, world.afterGrace);
    await evaluateLegacyReleases(world.afterGrace, { enabled: true, familyId: world.familyId });
    await simulateConfirmedOwnerContact(world.familyId, 'FINAL_OWNER');
    await evaluateLegacyReleases(world.afterFinal, { enabled: true, familyId: world.familyId });
    assert.equal(await sees(world.parul, world.documentId), true);
    await save(world.owner, 'DOCUMENT', world.documentId, [world.parulProfileId, world.strangerProfileId]);
    assert.equal(await sees(world.stranger, world.documentId), false);
    assert.equal((await call(world.stranger, `/api/v1/documents/${world.documentId}`)).status, 404);
    assert.equal(await sees(world.parul, world.documentId), true);
  });
});

type World = {
  owner: Auth;
  parul: Auth;
  other: Auth;
  stranger: Auth;
  familyId: string;
  parulProfileId: string;
  strangerProfileId: string;
  documentId: string;
  noteId: string;
  missed: Date;
  afterGrace: Date;
  afterFinal: Date;
};

async function setup(): Promise<World> {
  const owner = await register('Recipient Owner');
  const parulPhone = nextPhone();
  const otherPhone = nextPhone();
  const strangerPhone = nextPhone();
  const parulProfile = await addMember(owner, 'Parul Recipient', 'SPOUSE', parulPhone);
  const otherProfile = await addMember(owner, 'Helper Recipient', 'SIBLING', otherPhone);
  const strangerProfile = await addMember(owner, 'Relative Recipient', 'PARENT', strangerPhone);
  await addMember(owner, 'Child Recipient', 'CHILD');
  const parul = await register('Parul Recipient', parulPhone);
  const other = await register('Helper Recipient', otherPhone);
  const stranger = await register('Relative Recipient', strangerPhone);
  await ok(owner, `/api/v1/families/members/${parulProfile.id}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: true, accessLevel: 0 }) });
  await ok(owner, `/api/v1/families/members/${otherProfile.id}`, { method: 'PATCH', body: JSON.stringify({ isExecutor: true, accessLevel: 0 }) });
  const family = await ok<{ id: string }>(owner, '/api/v1/families/current');
  const document = await ok<{ id: string }>(owner, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName: 'Term insurance.pdf', documentType: 'INSURANCE', visibility: 'PRIVATE', storageUrl: 'https://files.example/term.pdf' }),
  });
  const note = await ok<{ id: string }>(owner, '/api/v1/confidential-instructions', {
    method: 'POST',
    body: JSON.stringify({
      instructionTitle: 'Important financial instructions',
      instructionCategory: 'INSURANCE',
      instructionText: `Keep the ${phrase} with Parul only.`,
      releaseTrigger: 'INACTIVITY',
    }),
  });
  const start = new Date('2026-02-01T00:00:00.000Z');
  const missed = new Date(start.getTime() + 10 * day + 60_000);
  return {
    owner, parul, other, stranger, familyId: family.id,
    parulProfileId: parulProfile.id, strangerProfileId: strangerProfile.id,
    documentId: document.id, noteId: note.id, missed,
    afterGrace: new Date(missed.getTime() + 72 * 60 * 60 * 1000 + 60_000),
    afterFinal: new Date(missed.getTime() + 72 * 60 * 60 * 1000 + 48 * 60 * 60 * 1000 + 120_000),
    start,
  } as World & { start: Date };
}

async function arm(world: World): Promise<void> {
  await ok(world.owner, '/api/v1/legacy-release-rules', {
    method: 'POST',
    body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: true, status: 'ACTIVE' }),
  });
  await activateLegacyPlan(base, world.owner, password);
  await prisma.legacyReleaseRule.updateMany({ where: { familyId: world.familyId, ownerUserId: world.owner.user.id }, data: { lastOwnerCheckInAt: new Date('2026-02-01T00:00:00.000Z') } });
}

async function save(auth: Auth, subjectType: string, subjectId: string, memberIds: string[]): Promise<void> {
  await ok(auth, '/api/v1/legacy-release-rules/verification/recipients', {
    method: 'PUT',
    body: JSON.stringify({ subjectType, subjectId, memberIds, password }),
  });
}

async function approve(world: World, userId: string, now: Date): Promise<void> {
  const request = await prisma.legacyVerificationRequest.findFirst({ where: { helperUserId: userId, case: { familyId: world.familyId } }, orderBy: { createdAt: 'desc' } });
  assert.ok(request);
  await respondToRequest(world.familyId, userId, request.id, 'APPROVE', password, now);
}

async function sees(auth: Auth, id: string): Promise<boolean> {
  const listed = await ok<{ id: string }[]>(auth, '/api/v1/documents');
  return listed.some((document) => document.id === id);
}

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }) });
}

async function addMember(auth: Auth, fullName: string, relationship: string, mobile?: string): Promise<Member> {
  return ok<Member>(auth, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName, relationship, ...(mobile ? { mobile } : {}) }) });
}

function nextPhone(): string {
  phones += 1;
  return `6${String(Date.now()).slice(-8)}${phones % 10}`;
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
