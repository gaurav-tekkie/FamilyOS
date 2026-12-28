import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string } };
type Member = { id: string; userId: string | null };
type Summary = {
  totalRecords: number;
  privateCount: number;
  sharedCount: number;
  documentCount: number;
  privateRecordIds: string[];
  sharedRecordIds: string[];
};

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
  await prisma.$disconnect();
});

describe('vault summary counters', () => {
  it('counts private, named shares, household access, and attachments from effective access', async () => {
    const owner = await register('Summary Owner');
    const spousePhone = nextPhone();
    const siblingPhone = nextPhone();
    const spouseProfile = await addMember(owner, 'Summary Spouse', spousePhone);
    const siblingProfile = await addMember(owner, 'Summary Sibling', siblingPhone, 'SIBLING');
    const spouse = await register('Summary Spouse', spousePhone);
    const sibling = await register('Summary Sibling', siblingPhone);
    await ok(owner, `/api/v1/families/members/${spouseProfile.id}`, { method: 'PATCH', body: JSON.stringify({ accessLevel: 4 }) });

    const privateAsset = await createAsset(owner, 'Private account');
    const spouseShare = await createAsset(owner, 'Spouse account');
    await ok(owner, `/api/v1/financial-assets/${spouseShare.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'SHARED', sharedWithUserIds: [spouse.user.id] }),
    });
    const multiShare = await createDocument(owner, 'Shared with both');
    await ok(owner, `/api/v1/documents/${multiShare.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'SHARED', sharedWithUserIds: [spouse.user.id, sibling.user.id] }),
    });
    const household = await createAsset(owner, 'Household account');
    await ok(owner, `/api/v1/financial-assets/${household.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'HOUSEHOLD' }),
    });
    const attached = await ok<{ id: string }>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Household statement', documentType: 'BANKING', assetId: household.id }),
    });
    const unshared = await createDocument(owner, 'Unshared note');
    const siblingOnly = await createDocument(owner, 'Sibling only note');
    await ok(owner, `/api/v1/documents/${siblingOnly.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'SHARED', sharedWithUserIds: [sibling.user.id] }),
    });
    const spousePrivate = await createDocument(spouse, 'Spouse private note');

    const ownerSummary = await summary(owner);
    assert.equal(ownerSummary.totalRecords, 6);
    assert.equal(ownerSummary.privateCount, 2);
    assert.equal(ownerSummary.sharedCount, 4);
    assert.equal(ownerSummary.documentCount, 4);
    assert.equal(ownerSummary.privateRecordIds.includes(privateAsset.id), true);
    assert.equal(ownerSummary.privateRecordIds.includes(unshared.id), true);
    assert.equal(ownerSummary.sharedRecordIds.includes(spouseShare.id), true);
    assert.equal(ownerSummary.sharedRecordIds.includes(multiShare.id), true);
    assert.equal(ownerSummary.sharedRecordIds.includes(household.id), true);
    assert.equal(ownerSummary.sharedRecordIds.includes(siblingOnly.id), true);
    assert.equal(ownerSummary.sharedRecordIds.includes(attached.id), false);
    assert.equal(ownerSummary.privateRecordIds.includes(spousePrivate.id), false);
    assert.equal(ownerSummary.sharedRecordIds.filter((id) => id === multiShare.id).length, 1);

    const adminSummary = await summary(spouse);
    assert.equal(adminSummary.privateRecordIds.includes(privateAsset.id), false);
    assert.equal(adminSummary.sharedRecordIds.includes(spouseShare.id), true);
    assert.equal(adminSummary.sharedRecordIds.includes(household.id), true);
    assert.equal(adminSummary.privateRecordIds.includes(spousePrivate.id), true);
    assert.equal(adminSummary.totalRecords, 4);
    assert.equal(adminSummary.sharedRecordIds.includes(siblingOnly.id), false);

    const siblingSummary = await summary(sibling);
    assert.equal(siblingSummary.sharedRecordIds.includes(spouseShare.id), false);
    assert.equal(siblingSummary.sharedRecordIds.includes(multiShare.id), true);
    assert.equal(siblingSummary.sharedRecordIds.includes(siblingOnly.id), true);
    assert.equal(siblingSummary.privateRecordIds.includes(privateAsset.id), false);

    await ok(owner, `/api/v1/families/members/${siblingProfile.id}`, { method: 'DELETE' });
    const afterRemoval = await summary(owner);
    assert.equal(afterRemoval.sharedRecordIds.includes(multiShare.id), true);
    assert.equal(afterRemoval.privateRecordIds.includes(siblingOnly.id), true);
    assert.equal(afterRemoval.sharedRecordIds.includes(siblingOnly.id), false);
    await ok(owner, `/api/v1/documents/${multiShare.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'PRIVATE' }),
    });
    const reclaimed = await summary(owner);
    assert.equal(reclaimed.privateRecordIds.includes(multiShare.id), true);
    assert.equal(reclaimed.sharedRecordIds.includes(multiShare.id), false);
    assert.equal((await summary(spouse)).sharedRecordIds.includes(multiShare.id), false);
  });

  it('keeps prepared Legacy records private and counts only an active grant as current access', async () => {
    const owner = await register('Legacy Summary Owner');
    const spousePhone = nextPhone();
    const spouseProfile = await addMember(owner, 'Legacy Summary Spouse', spousePhone);
    const spouse = await register('Legacy Summary Spouse', spousePhone);
    const prepared = await createDocument(owner, 'Prepared legacy record');
    await ok(owner, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'DOCUMENT', subjectId: prepared.id, memberIds: [spouseProfile.id], password }),
    });

    const ownerPrepared = await summary(owner);
    assert.equal(ownerPrepared.privateRecordIds.includes(prepared.id), true);
    assert.equal(ownerPrepared.sharedRecordIds.includes(prepared.id), false);
    assert.equal(ownerPrepared.sharedCount, 0);
    const spousePrepared = await summary(spouse);
    assert.equal(spousePrepared.totalRecords, 0);
    assert.equal(spousePrepared.privateRecordIds.includes(prepared.id), false);
    assert.equal(spousePrepared.sharedRecordIds.includes(prepared.id), false);

    const family = await ok<{ id: string }>(owner, '/api/v1/families/current');
    const rule = await prisma.legacyReleaseRule.create({
      data: { familyId: family.id, ownerUserId: owner.user.id, status: 'DISABLED' },
    });
    const verification = await prisma.legacyVerificationCase.create({
      data: {
        familyId: family.id,
        ruleId: rule.id,
        state: 'RELEASED',
        checkInSnapshot: new Date(),
        overdueAt: new Date(),
        graceEndsAt: new Date(),
        requiredApprovals: 0,
        releasedAt: new Date(),
      },
    });
    await prisma.legacyReleaseGrant.create({
      data: {
        caseId: verification.id,
        familyId: family.id,
        subjectType: 'DOCUMENT',
        subjectId: prepared.id,
        recipientMemberId: spouseProfile.id,
        recipientUserId: spouse.user.id,
      },
    });

    const ownerReleased = await summary(owner);
    assert.equal(ownerReleased.privateRecordIds.includes(prepared.id), true);
    assert.equal(ownerReleased.sharedRecordIds.includes(prepared.id), false);
    const spouseReleased = await summary(spouse);
    assert.equal(spouseReleased.totalRecords, 1);
    assert.equal(spouseReleased.privateCount, 0);
    assert.equal(spouseReleased.sharedCount, 0);
    assert.equal((await ok<{ id: string }[]>(spouse, '/api/v1/documents')).some((document) => document.id === prepared.id), true);
  });
});

async function summary(auth: Auth): Promise<Summary> {
  return ok<Summary>(auth, '/api/v1/dashboard/vault-summary');
}

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }),
  });
}

async function addMember(auth: Auth, fullName: string, mobile: string, relationship = 'SPOUSE'): Promise<Member> {
  return ok<Member>(auth, '/api/v1/families/members', {
    method: 'POST',
    body: JSON.stringify({ fullName, relationship, mobile }),
  });
}

async function createAsset(auth: Auth, assetName: string): Promise<{ id: string }> {
  return ok<{ id: string }>(auth, '/api/v1/financial-assets', {
    method: 'POST',
    body: JSON.stringify({ assetName, assetType: 'BANK_ACCOUNT' }),
  });
}

async function createDocument(auth: Auth, fileName: string): Promise<{ id: string }> {
  return ok<{ id: string }>(auth, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName, documentType: 'OTHER', isSharedWithFamily: false }),
  });
}

async function ok<T>(auth: Auth | null, path: string, init?: RequestInit): Promise<T> {
  const response = await call(auth, path, init);
  assert.equal(response.status < 300, true, `${init?.method ?? 'GET'} ${path} -> ${response.status} ${JSON.stringify(response.body)}`);
  return response.body as T;
}

async function call(auth: Auth | null, path: string, init: RequestInit = {}): Promise<{ status: number; body: unknown }> {
  const headers = new Headers(init.headers);
  if (auth) headers.set('authorization', `Bearer ${auth.accessToken}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      body = text;
    }
  }
  return { status: response.status, body };
}

function nextPhone(): string {
  phones += 1;
  return `6${String(Date.now()).slice(-8)}${phones % 10}`;
}
