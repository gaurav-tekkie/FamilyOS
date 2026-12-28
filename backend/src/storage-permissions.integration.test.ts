import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string } };
type Doc = { id: string; familyId: string; storageUrl: string; fileName: string; visibility: string };
type Member = { id: string; userId: string | null; photoUrl: string | null };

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

describe('file storage and household write permissions', () => {
  it('rejects client storage paths and serves downloads only from the document record', async () => {
    const owner = await register('Storage Owner');
    const memberPhone = nextPhone();
    await addMember(owner, 'Storage Member', memberPhone, 'SIBLING');
    const member = await register('Storage Member', memberPhone);

    const owned = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Owner paper', documentType: 'OTHER', visibility: 'PRIVATE' }),
    });
    assert.equal((await upload(owner, owned.id, 'owner.pdf')).status, 200);
    const stored = await ok<Doc>(owner, `/api/v1/documents/${owned.id}`);
    assert.equal(stored.storageUrl.startsWith(`local:${stored.familyId}/${owned.id}/`), true);
    const ownerDownload = await fetch(`${base}/api/v1/documents/${owned.id}/download`, {
      headers: { authorization: `Bearer ${owner.accessToken}` },
    });
    assert.equal(ownerDownload.status, 200);
    assert.equal(Buffer.from(await ownerDownload.arrayBuffer()).equals(Buffer.from([1, 2, 3])), true);

    const stolenCreate = await call(member, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'Stolen paper',
        documentType: 'OTHER',
        visibility: 'PRIVATE',
        storageUrl: stored.storageUrl,
      }),
    });
    assert.equal(stolenCreate.status, 400);

    const attacker = await ok<Doc>(member, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Attacker paper', documentType: 'OTHER', visibility: 'PRIVATE' }),
    });
    await prisma.document.update({
      where: { id: attacker.id },
      data: { storageUrl: stored.storageUrl },
    });
    const stolenDownload = await call(member, `/api/v1/documents/${attacker.id}/download`);
    assert.equal(stolenDownload.status, 404);
    const ownerStill = await fetch(`${base}/api/v1/documents/${owned.id}/download`, {
      headers: { authorization: `Bearer ${owner.accessToken}` },
    });
    assert.equal(ownerStill.status, 200);

    const shared = await ok<Doc>(owner, `/api/v1/documents/${owned.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'SHARED', sharedWithUserIds: [member.user.id] }),
    });
    assert.equal(shared.visibility, 'SHARED');
    assert.equal((await call(member, `/api/v1/documents/${owned.id}`)).status, 200);
    assert.equal((await upload(member, owned.id, 'shared.pdf')).status, 200);
    await ok(owner, `/api/v1/documents/${owned.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'PRIVATE' }),
    });
    assert.equal((await call(member, `/api/v1/documents/${owned.id}`)).status, 404);
    assert.equal((await call(member, `/api/v1/documents/${owned.id}/download`)).status, 404);
  });

  it('rejects client photo paths and reads only the member photo record', async () => {
    const owner = await register('Photo Owner');
    const memberPhone = nextPhone();
    const profile = await addMember(owner, 'Photo Member', memberPhone, 'SIBLING');
    const member = await register('Photo Member', memberPhone);
    const members = await ok<Member[]>(owner, '/api/v1/families/members');
    const ownerProfile = members.find((row) => row.userId === owner.user.id);
    assert.ok(ownerProfile);

    const paper = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Photo bait', documentType: 'OTHER', visibility: 'PRIVATE' }),
    });
    assert.equal((await upload(owner, paper.id, 'bait.pdf')).status, 200);
    const stored = await ok<Doc>(owner, `/api/v1/documents/${paper.id}`);

    const rejected = await call(member, `/api/v1/families/members/${profile.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ photoUrl: stored.storageUrl }),
    });
    assert.equal(rejected.status, 400);

    const photoBody = new FormData();
    photoBody.append('file', new Blob([Uint8Array.from([0xff, 0xd8, 0xff, 0xdb])], { type: 'image/jpeg' }), 'photo.jpg');
    assert.equal((await call(owner, `/api/v1/families/members/${ownerProfile.id}/photo`, { method: 'POST', body: photoBody })).status, 200);
    const ownerPhoto = await fetch(`${base}/api/v1/families/members/${ownerProfile.id}/photo`, {
      headers: { authorization: `Bearer ${owner.accessToken}` },
    });
    assert.equal(ownerPhoto.status, 200);

    await prisma.familyMember.update({
      where: { id: profile.id },
      data: { photoUrl: stored.storageUrl },
    });
    assert.equal((await call(member, `/api/v1/families/members/${profile.id}/photo`)).status, 404);
    const ownerPhotoAgain = await fetch(`${base}/api/v1/families/members/${ownerProfile.id}/photo`, {
      headers: { authorization: `Bearer ${owner.accessToken}` },
    });
    assert.equal(ownerPhotoAgain.status, 200);
  });

  it('keeps confidential-note audit behind the same read check as the note', async () => {
    const owner = await register('Note Owner');
    const memberPhone = nextPhone();
    await addMember(owner, 'Note Member', memberPhone, 'SIBLING');
    const member = await register('Note Member', memberPhone);
    const note = await ok<{ id: string }>(owner, '/api/v1/confidential-instructions', {
      method: 'POST',
      body: JSON.stringify({
        instructionTitle: 'Private note',
        instructionCategory: 'LEGAL',
        instructionText: 'Owner only.',
        releaseTrigger: 'MANUAL',
      }),
    });
    assert.equal((await ok<unknown[]>(owner, `/api/v1/confidential-instructions/${note.id}/audit`)).length > 0, true);
    assert.equal((await call(member, `/api/v1/confidential-instructions/${note.id}`)).status, 404);
    assert.equal((await call(member, `/api/v1/confidential-instructions/${note.id}/audit`)).status, 404);
  });

  it('keeps VIEWER read-only and lets only the owner grant ADMIN', async () => {
    const owner = await register('Role Owner');
    const viewerPhone = nextPhone();
    const adminPhone = nextPhone();
    await addMember(owner, 'Role Viewer', viewerPhone, 'SIBLING');
    await addMember(owner, 'Role Admin', adminPhone, 'SPOUSE');
    const viewer = await register('Role Viewer', viewerPhone);
    const spouse = await register('Role Admin', adminPhone);
    const spouseProfile = (await ok<Member[]>(owner, '/api/v1/families/members')).find((row) => row.userId === spouse.user.id);
    assert.ok(spouseProfile);
    await ok(owner, `/api/v1/families/members/${spouseProfile.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ accessLevel: 4 }),
    });

    assert.equal((await call(spouse, '/api/v1/families/invitations', {
      method: 'POST',
      body: JSON.stringify({ role: 'ADMIN' }),
    })).status, 403);
    const family = await ok<{ id: string }>(owner, '/api/v1/families/current');
    const memberships = await ok<{ id: string; userId: string; role: string }[]>(owner, `/api/v1/families/${family.id}/memberships`);
    const viewerMembership = memberships.find((row) => row.userId === viewer.user.id);
    assert.ok(viewerMembership);
    const updated = await ok<{ role: string }>(owner, `/api/v1/families/${family.id}/memberships/${viewerMembership.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ role: 'VIEWER' }),
    });
    assert.equal(updated.role, 'VIEWER');

    const household = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Household paper', documentType: 'OTHER', visibility: 'HOUSEHOLD' }),
    });
    assert.equal((await upload(owner, household.id, 'household.pdf')).status, 200);
    assert.equal((await call(viewer, `/api/v1/documents/${household.id}`)).status, 200);
    assert.equal((await call(viewer, `/api/v1/documents/${household.id}/download`)).status, 200);
    assert.equal((await call(viewer, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Viewer paper', documentType: 'OTHER' }),
    })).status, 403);
    assert.equal((await call(viewer, `/api/v1/documents/${household.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ fileName: 'Changed' }),
    })).status, 403);
    assert.equal((await upload(viewer, household.id, 'viewer.pdf')).status, 403);
    assert.equal((await call(viewer, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Viewer account' }),
    })).status, 403);

    const ownerAdminInvite = await call(owner, '/api/v1/families/invitations', {
      method: 'POST',
      body: JSON.stringify({ role: 'ADMIN' }),
    });
    assert.equal(ownerAdminInvite.status, 201);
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
  return `6${String(Date.now()).slice(-8)}${phones % 10}`;
}
