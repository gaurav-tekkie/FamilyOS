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
type Member = { id: string; userId: string | null; accessLevel: number };
type Doc = { id: string; fileName: string; createdByUserId: string | null; createdByName: string | null; uploadedById: string | null; isSharedWithFamily: boolean; visibility: 'PRIVATE' | 'SHARED' | 'HOUSEHOLD' | 'LEGACY'; storageUrl: string };
type Family = { id: string };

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
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const address = server.address() as AddressInfo;
  base = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  await prisma.$disconnect();
});

describe('co-admin vault access', () => {
  it('lets a co-admin manage documents and keeps household ownership with the owner', async () => {
    const owner = await register('Gaurav');
    const spousePhone = nextPhone();
    const memberPhone = nextPhone();
    const spouseProfile = await addMember(owner, 'Parul', spousePhone);
    const memberProfile = await addMember(owner, 'Sibling', memberPhone, 'SIBLING');
    const coAdmin = await register('Parul', spousePhone);
    const member = await register('Sibling', memberPhone);
    await ok(owner, `/api/v1/families/members/${spouseProfile.id}`, { method: 'PATCH', body: JSON.stringify({ accessLevel: 4 }) });
    const granted = (await ok<Member[]>(owner, '/api/v1/families/members')).find((person) => person.id === spouseProfile.id);
    assert.equal(granted?.accessLevel, 4);
    assert.equal(granted?.userId, coAdmin.user.id);

    const ownerDocument = await createDocument(owner, 'SBI Account');
    const ownerUpload = await upload(owner, ownerDocument.id, 'sbi.pdf');
    assert.equal(ownerUpload.status, 200);
    assert.equal((ownerUpload.body as Doc).uploadedById, owner.user.id);

    const coAdminDocument = await createDocument(coAdmin, 'LIC Policy');
    assert.equal(coAdminDocument.uploadedById, coAdmin.user.id);
    const coAdminUpload = await upload(coAdmin, coAdminDocument.id, 'lic.pdf');
    assert.equal(coAdminUpload.status, 200);

    const edited = await ok<Doc>(coAdmin, `/api/v1/documents/${coAdminDocument.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ fileName: 'LIC Policy Updated' }),
    });
    assert.equal(edited.fileName, 'LIC Policy Updated');

    const shared = await ok<Doc>(coAdmin, `/api/v1/documents/${coAdminDocument.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isSharedWithFamily: true }),
    });
    assert.equal(shared.isSharedWithFamily, true);
    const unshared = await ok<Doc>(coAdmin, `/api/v1/documents/${coAdminDocument.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isSharedWithFamily: false }),
    });
    assert.equal(unshared.isSharedWithFamily, false);
    await ok(coAdmin, `/api/v1/documents/${coAdminDocument.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isSharedWithFamily: true }),
    });

    const memberDocument = await createDocument(member, 'PAN Card');
    assert.equal(memberDocument.uploadedById, member.user.id);
    assert.equal((await upload(member, memberDocument.id, 'pan.pdf')).status, 200);
    const memberEdit = await ok<Doc>(member, `/api/v1/documents/${memberDocument.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ fileName: 'PAN Card Copy' }),
    });
    assert.equal(memberEdit.fileName, 'PAN Card Copy');

    const hidden = await call(member, `/api/v1/documents/${ownerDocument.id}`);
    assert.equal(hidden.status, 404);
    assert.equal((await call(member, `/api/v1/documents/${ownerDocument.id}/download`)).status, 404);
    assert.equal((await call(coAdmin, `/api/v1/documents/${ownerDocument.id}`)).status, 404);
    assert.equal((await call(coAdmin, `/api/v1/documents/${ownerDocument.id}/download`)).status, 404);
    const coAdminCategory = await ok<Doc[]>(coAdmin, '/api/v1/documents?documentType=OTHER');
    const memberCategory = await ok<Doc[]>(member, '/api/v1/documents?documentType=OTHER');
    assert.equal(coAdminCategory.some((document) => document.id === ownerDocument.id), false);
    assert.equal(memberCategory.some((document) => document.id === ownerDocument.id), false);
    const coAdminSearch = await ok<{ citations: { title: string }[] }>(coAdmin, '/api/v1/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ query: 'SBI Account' }),
    });
    const memberSearch = await ok<{ citations: { title: string }[] }>(member, '/api/v1/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ query: 'SBI Account' }),
    });
    const ownSearch = await ok<{ citations: { title: string }[] }>(member, '/api/v1/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ query: 'PAN Card Copy' }),
    });
    assert.equal(coAdminSearch.citations.some((citation) => citation.title === 'SBI Account'), false);
    assert.equal(memberSearch.citations.some((citation) => citation.title === 'SBI Account'), false);
    assert.equal(ownSearch.citations.some((citation) => citation.title === 'PAN Card Copy'), true);
    const vaultItem = await ok<{ id: string; ownerMemberId: string | null; familyAccessible: boolean }>(coAdmin, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'PROPERTY', assetName: 'Parul Property', familyAccessible: false }),
    });
    assert.equal(vaultItem.ownerMemberId, spouseProfile.id);
    assert.equal(vaultItem.familyAccessible, false);
    const coAdminAssets = await ok<{ id: string }[]>(coAdmin, '/api/v1/financial-assets');
    const memberAssets = await ok<{ id: string }[]>(member, '/api/v1/financial-assets');
    const ownerAssets = await ok<{ id: string }[]>(owner, '/api/v1/financial-assets');
    assert.equal(coAdminAssets.some((asset) => asset.id === vaultItem.id), true);
    assert.equal(memberAssets.some((asset) => asset.id === vaultItem.id), false);
    assert.equal(ownerAssets.some((asset) => asset.id === vaultItem.id), false);
    const personal = await ok<{ id: string; createdByUserId: string | null; ownerMemberId: string | null; visibility: string }>(member, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Member Account' }),
    });
    assert.equal(personal.createdByUserId, member.user.id);
    assert.equal(personal.visibility, 'PRIVATE');
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/financial-assets')).some((asset) => asset.id === personal.id), false);
    assert.equal((await call(member, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) })).status, 403);
    const memberList = await ok<Doc[]>(member, '/api/v1/documents');
    assert.equal(memberList.some((document) => document.id === ownerDocument.id), false);
    assert.equal(memberList.some((document) => document.id === memberDocument.id), true);
    assert.equal(memberList.some((document) => document.id === coAdminDocument.id), true);

    const blockedEdit = await call(member, `/api/v1/documents/${ownerDocument.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ fileName: 'Taken' }),
    });
    assert.equal(blockedEdit.status, 404);

    const transfer = await call(coAdmin, '/api/v1/family/transfer-ownership', {
      method: 'POST',
      body: JSON.stringify({ memberId: memberProfile.id }),
    });
    assert.equal(transfer.status, 403);
    const dissolve = await call(coAdmin, '/api/v1/family/dissolve', {
      method: 'POST',
      body: JSON.stringify({ confirmation: 'DISSOLVE' }),
    });
    assert.equal(dissolve.status, 403);

    const ownerFamily = await ok<Family>(owner, '/api/v1/families/current');
    const coAdminFamily = await ok<Family>(coAdmin, '/api/v1/families/current');
    assert.equal(coAdminFamily.id, ownerFamily.id);
    const ownerList = await ok<Doc[]>(owner, '/api/v1/documents');
    const coAdminList = await ok<Doc[]>(coAdmin, '/api/v1/documents');
    assert.equal(ownerList.some((document) => document.id === coAdminDocument.id), true);
    assert.equal(coAdminList.some((document) => document.id === coAdminDocument.id), true);
    assert.equal(coAdminList.some((document) => document.id === ownerDocument.id), false);
    assert.equal(ownerList.some((document) => document.fileName === 'SBI Account' && document.isSharedWithFamily === false), true);

    const kept = await createDocument(owner, 'Gaurav Policy');
    await ok(owner, `/api/v1/documents/${kept.id}`, { method: 'PATCH', body: JSON.stringify({ isSharedWithFamily: true }) });
    const attached = await upload(coAdmin, kept.id, 'gaurav.pdf');
    assert.equal(attached.status, 200);
    assert.equal((attached.body as Doc).createdByUserId, owner.user.id);
    assert.equal((await call(coAdmin, `/api/v1/documents/${kept.id}`, { method: 'PATCH', body: JSON.stringify({ isSharedWithFamily: false }) })).status, 403);
    assert.equal((await call(coAdmin, `/api/v1/documents/${kept.id}`, { method: 'DELETE' })).status, 403);
    const stillThere = await ok<Doc[]>(owner, '/api/v1/documents');
    assert.equal(stillThere.some((document) => document.id === kept.id && document.isSharedWithFamily), true);

    const ownerAsset = await ok<{ id: string; createdByUserId: string | null }>(owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'INSURANCE', assetName: 'Owner Policy', familyAccessible: true }),
    });
    assert.equal(ownerAsset.createdByUserId, owner.user.id);
    const filedOnAsset = await ok<Doc>(coAdmin, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Owner Policy Copy', documentType: 'INSURANCE', assetId: ownerAsset.id, isSharedWithFamily: false }),
    });
    assert.equal(filedOnAsset.createdByUserId, owner.user.id);
    assert.equal(filedOnAsset.visibility, 'HOUSEHOLD');
    assert.equal((await call(coAdmin, `/api/v1/documents/${filedOnAsset.id}`, { method: 'DELETE' })).status, 403);
    assert.equal((await call(coAdmin, `/api/v1/documents/${filedOnAsset.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isSharedWithFamily: false }),
    })).status, 403);
    const ownerStillSeesFile = await ok<Doc[]>(owner, '/api/v1/documents');
    const coAdminStillSeesFile = await ok<Doc[]>(coAdmin, '/api/v1/documents');
    assert.equal(ownerStillSeesFile.some((document) => document.id === filedOnAsset.id), true);
    assert.equal(coAdminStillSeesFile.some((document) => document.id === filedOnAsset.id), true);

    assert.equal((await call(coAdmin, `/api/v1/financial-assets/${ownerAsset.id}`, { method: 'DELETE' })).status, 403);
    assert.equal((await call(coAdmin, `/api/v1/financial-assets/${ownerAsset.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ familyAccessible: false }),
    })).status, 403);
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/financial-assets')).some((asset) => asset.id === ownerAsset.id), true);

    const bank = await ok<{ id: string }>(owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'SBI Savings', familyAccessible: false }),
    });
    const statement = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'SBI Savings',
        documentType: 'BANKING',
        assetId: bank.id,
        isSharedWithFamily: false,
        storageUrl: 'https://files.example/sbi.pdf',
      }),
    });
    assert.equal(statement.isSharedWithFamily, false);
    assert.equal((await call(coAdmin, `/api/v1/documents/${statement.id}`)).status, 404);
    await ok(owner, `/api/v1/financial-assets/${bank.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ familyAccessible: true }),
    });
    const sharedStatement = await ok<Doc>(coAdmin, `/api/v1/documents/${statement.id}`);
    assert.equal(sharedStatement.isSharedWithFamily, true);
    const coAdminBank = (await ok<{ id: string; attentionCount: number }[]>(coAdmin, '/api/v1/dashboard/vault-metrics')).find((metric) => metric.id === 'bank');
    const ownerBank = (await ok<{ id: string; attentionCount: number }[]>(owner, '/api/v1/dashboard/vault-metrics')).find((metric) => metric.id === 'bank');
    assert.equal(coAdminBank?.attentionCount, 0);
    assert.equal(ownerBank?.attentionCount, 0);
  });

  it('keeps a private document with its creator until they share it', async () => {
    const owner = await register('Gaurav');
    const spousePhone = nextPhone();
    const siblingPhone = nextPhone();
    await addMember(owner, 'Parul', spousePhone);
    await addMember(owner, 'Sibling', siblingPhone, 'SIBLING');
    const parul = await register('Parul', spousePhone);
    const sibling = await register('Sibling', siblingPhone);
    const medical = await ok<Doc>(parul, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Medical Report', documentType: 'MEDICAL' }),
    });
    assert.equal(medical.visibility, 'PRIVATE');
    assert.equal(medical.createdByUserId, parul.user.id);
    assert.equal(medical.createdByName, 'Parul');
    assert.equal((await call(owner, `/api/v1/documents/${medical.id}`)).status, 404);
    assert.equal((await call(sibling, `/api/v1/documents/${medical.id}`)).status, 404);
    assert.equal((await ok<{ citations: { title: string }[] }>(owner, '/api/v1/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ query: 'Medical Report' }),
    })).citations.some((citation) => citation.title === 'Medical Report'), false);

    const shared = await ok<Doc>(parul, `/api/v1/documents/${medical.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'SHARED', sharedWithUserIds: [owner.user.id] }),
    });
    assert.equal(shared.visibility, 'SHARED');
    assert.equal((await ok<Doc>(owner, `/api/v1/documents/${medical.id}`)).fileName, 'Medical Report');
    assert.equal((await call(sibling, `/api/v1/documents/${medical.id}`)).status, 404);
    const updatedByGaurav = await ok<Doc>(owner, `/api/v1/documents/${medical.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ fileName: 'Medical Report Copy' }),
    });
    assert.equal(updatedByGaurav.fileName, 'Medical Report Copy');
    assert.equal(updatedByGaurav.createdByUserId, parul.user.id);
    assert.equal((await call(owner, `/api/v1/documents/${medical.id}`, { method: 'DELETE' })).status, 403);
    assert.equal((await call(owner, `/api/v1/documents/${medical.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'PRIVATE' }),
    })).status, 403);
    assert.equal((await ok<{ citations: { title: string }[] }>(owner, '/api/v1/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ query: 'Medical Report' }),
    })).citations.some((citation) => citation.title === 'Medical Report Copy'), true);

    await ok(parul, `/api/v1/documents/${medical.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'PRIVATE' }),
    });
    assert.equal((await call(owner, `/api/v1/documents/${medical.id}`)).status, 404);
    assert.equal((await ok<Doc[]>(parul, '/api/v1/documents')).some((document) => document.id === medical.id), true);

    const home = await ok<{ id: string; visibility: string }>(owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'INSURANCE', assetName: 'Home Insurance', visibility: 'HOUSEHOLD' }),
    });
    assert.equal(home.visibility, 'HOUSEHOLD');
    const parulProfile = (await ok<Member[]>(owner, '/api/v1/families/members')).find((person) => person.userId === parul.user.id);
    assert.ok(parulProfile);
    await ok(owner, `/api/v1/families/members/${parulProfile.id}`, { method: 'PATCH', body: JSON.stringify({ accessLevel: 4 }) });
    assert.equal((await ok<{ id: string }[]>(parul, '/api/v1/financial-assets')).some((asset) => asset.id === home.id), true);
    assert.equal((await ok<{ id: string }[]>(sibling, '/api/v1/financial-assets')).some((asset) => asset.id === home.id), true);
    assert.equal((await call(sibling, `/api/v1/financial-assets/${home.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ assetName: 'Sibling rename' }),
    })).status, 403);
    const maintained = await ok<{ id: string; assetName: string; createdByUserId: string | null }>(parul, `/api/v1/financial-assets/${home.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ assetName: 'Home Insurance Policy' }),
    });
    assert.equal(maintained.assetName, 'Home Insurance Policy');
    assert.equal(maintained.createdByUserId, owner.user.id);
    const policyFile = await ok<Doc>(parul, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Home Insurance Policy', documentType: 'INSURANCE', assetId: home.id }),
    });
    assert.equal(policyFile.createdByUserId, owner.user.id);
    assert.equal((await upload(parul, policyFile.id, 'policy.pdf')).status, 200);
    assert.equal((await ok<Doc>(owner, `/api/v1/documents/${policyFile.id}`)).createdByUserId, owner.user.id);
    assert.equal((await call(parul, `/api/v1/documents/${policyFile.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'PRIVATE' }),
    })).status, 403);
    assert.equal((await call(parul, `/api/v1/financial-assets/${home.id}`, { method: 'DELETE' })).status, 403);
  });

  it('lets a standard member create, share, and reclaim a private record', async () => {
    const owner = await register('Vault Owner');
    const memberPhone = nextPhone();
    const memberProfile = await addMember(owner, 'Vault Member', memberPhone, 'CHILD');
    const member = await register('Vault Member', memberPhone);
    const medical = await ok<{ id: string; createdByUserId: string | null; ownerMemberId: string | null; visibility: string }>(member, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Medical Report', documentType: 'MEDICAL', isSharedWithFamily: false }),
    });
    assert.equal(medical.createdByUserId, member.user.id);
    assert.equal(medical.ownerMemberId, memberProfile.id);
    assert.equal(medical.visibility, 'PRIVATE');
    assert.equal((await upload(member, medical.id, 'medical.pdf')).status, 200);
    assert.equal((await call(owner, `/api/v1/documents/${medical.id}`)).status, 404);

    const shared = await ok<{ createdByUserId: string | null; visibility: string }>(member, `/api/v1/documents/${medical.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'SHARED', sharedWithUserIds: [owner.user.id] }),
    });
    assert.equal(shared.visibility, 'SHARED');
    assert.equal(shared.createdByUserId, member.user.id);
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/documents')).some((document) => document.id === medical.id), true);

    await ok(member, `/api/v1/documents/${medical.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'PRIVATE' }),
    });
    assert.equal((await call(owner, `/api/v1/documents/${medical.id}`)).status, 404);
    assert.equal((await ok<{ id: string }[]>(member, '/api/v1/documents')).some((document) => document.id === medical.id), true);

    const privateAsset = await ok<{ id: string; visibility: string }>(member, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Private account', visibility: 'PRIVATE' }),
    });
    assert.equal(privateAsset.visibility, 'PRIVATE');
    const householdAsset = await ok<{ id: string; visibility: string }>(member, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'INSURANCE', assetName: 'Household policy', visibility: 'HOUSEHOLD' }),
    });
    assert.equal(householdAsset.visibility, 'HOUSEHOLD');
    assert.equal((await call(member, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Legacy account', visibility: 'LEGACY' }),
    })).status, 400);
    assert.equal((await call(member, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Legacy file.pdf', documentType: 'OTHER', visibility: 'LEGACY', storageUrl: 'https://files.example/legacy.pdf' }),
    })).status, 400);
    assert.equal((await call(member, `/api/v1/financial-assets/${privateAsset.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'LEGACY' }),
    })).status, 400);
    assert.equal((await call(member, `/api/v1/financial-assets/${householdAsset.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'LEGACY' }),
    })).status, 400);
    assert.equal((await call(member, `/api/v1/documents/${medical.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'LEGACY' }),
    })).status, 400);
    assert.equal((await prisma.financialAsset.findUnique({ where: { id: privateAsset.id } }))?.visibility, 'PRIVATE');
    assert.equal((await prisma.financialAsset.findUnique({ where: { id: householdAsset.id } }))?.visibility, 'HOUSEHOLD');

    await prisma.financialAsset.update({ where: { id: privateAsset.id }, data: { visibility: 'LEGACY', familyAccessible: false } });
    const historical = await ok<{ id: string; visibility: string }>(member, `/api/v1/financial-assets/${privateAsset.id}`);
    assert.equal(historical.visibility, 'LEGACY');
    assert.equal((await call(owner, `/api/v1/financial-assets/${privateAsset.id}`)).status, 404);
    const attached = await ok<{ id: string; visibility: string }>(member, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Historical statement.pdf', documentType: 'BANKING', assetId: privateAsset.id, storageUrl: 'https://files.example/historical.pdf' }),
    });
    assert.equal(attached.visibility, 'PRIVATE');
    assert.equal((await prisma.financialAsset.findUnique({ where: { id: privateAsset.id } }))?.visibility, 'LEGACY');

    const legacy = await ok<{ id: string; createdByUserId: string }>(member, '/api/v1/confidential-instructions', {
      method: 'POST',
      body: JSON.stringify({
        instructionTitle: 'Personal legacy note',
        instructionCategory: 'LEGACY',
        instructionText: 'Keep this with me.',
        releaseTrigger: 'MANUAL',
      }),
    });
    assert.equal(legacy.createdByUserId, member.user.id);
    assert.equal((await call(member, '/api/v1/family/transfer-ownership', { method: 'POST', body: JSON.stringify({ userId: owner.user.id }) })).status, 403);
    assert.equal((await call(member, '/api/v1/family/dissolve', { method: 'POST', body: JSON.stringify({ confirmation: 'DISSOLVE' }) })).status, 403);
  });
});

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

async function createDocument(auth: Auth, fileName: string): Promise<Doc> {
  return ok<Doc>(auth, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName, documentType: 'OTHER', isSharedWithFamily: false }),
  });
}

async function upload(auth: Auth, documentId: string, fileName: string): Promise<{ status: number; body: unknown }> {
  const body = new FormData();
  body.append('file', new Blob([Uint8Array.from([1, 2, 3])], { type: 'application/pdf' }), fileName);
  return call(auth, `/api/v1/documents/${documentId}/upload`, { method: 'POST', body });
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
  return `7${String(Date.now()).slice(-8)}${phones % 10}`;
}
