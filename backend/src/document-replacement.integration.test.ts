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
type Doc = { id: string; fileName: string; visibility: string; createdByUserId: string | null };
type Member = { id: string; userId: string | null };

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

describe('shared document replacement permissions', () => {
  it('lets a named editor replace a file and blocks a named viewer', async () => {
    const owner = await register('Share Owner');
    const editorPhone = nextPhone();
    const viewerPhone = nextPhone();
    await addMember(owner, 'Named Editor', editorPhone, 'SPOUSE');
    await addMember(owner, 'Named Viewer', viewerPhone, 'SIBLING');
    const editor = await register('Named Editor', editorPhone);
    const viewer = await register('Named Viewer', viewerPhone);

    const paper = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Shared paper', documentType: 'OTHER', visibility: 'PRIVATE' }),
    });
    assert.equal((await upload(owner, paper.id, 'owner.pdf')).status, 200);

    await ok(owner, `/api/v1/documents/${paper.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        visibility: 'SHARED',
        sharedWithUserIds: [editor.user.id, viewer.user.id],
        sharedEditorIds: [editor.user.id],
      }),
    });

    assert.equal((await call(viewer, `/api/v1/documents/${paper.id}`)).status, 200);
    assert.equal((await call(viewer, `/api/v1/documents/${paper.id}/download`)).status, 200);
    assert.equal((await call(viewer, `/api/v1/documents/${paper.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ fileName: 'Viewer rename' }),
    })).status, 403);
    assert.equal((await upload(viewer, paper.id, 'viewer.pdf')).status, 403);
    assert.equal((await ok<Doc>(owner, `/api/v1/documents/${paper.id}`)).fileName, 'Shared paper');

    assert.equal((await call(editor, `/api/v1/documents/${paper.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ fileName: 'Editor rename' }),
    })).status, 200);
    assert.equal((await upload(editor, paper.id, 'editor.pdf')).status, 200);
    assert.equal((await ok<Doc>(owner, `/api/v1/documents/${paper.id}`)).fileName, 'Editor rename');
    assert.equal((await ok<Doc>(owner, `/api/v1/documents/${paper.id}`)).createdByUserId, owner.user.id);
  });

  it('keeps an omitted editor list as named-editor access', async () => {
    const owner = await register('Compat Owner');
    const memberPhone = nextPhone();
    await addMember(owner, 'Compat Member', memberPhone, 'SPOUSE');
    const member = await register('Compat Member', memberPhone);
    const paper = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Compat paper', documentType: 'OTHER', visibility: 'PRIVATE' }),
    });
    await ok(owner, `/api/v1/documents/${paper.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'SHARED', sharedWithUserIds: [member.user.id] }),
    });
    assert.equal((await upload(member, paper.id, 'compat.pdf')).status, 200);
  });

  it('lets a household editor replace a file and blocks a household viewer', async () => {
    const owner = await register('House Owner');
    const editorPhone = nextPhone();
    const viewerPhone = nextPhone();
    await addMember(owner, 'House Editor', editorPhone, 'SPOUSE');
    await addMember(owner, 'House Viewer', viewerPhone, 'CHILD');
    const editor = await register('House Editor', editorPhone);
    const viewer = await register('House Viewer', viewerPhone);
    const editorProfile = (await ok<Member[]>(owner, '/api/v1/families/members')).find((row) => row.userId === editor.user.id);
    assert.ok(editorProfile);
    await ok(owner, `/api/v1/families/members/${editorProfile.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ accessLevel: 4 }),
    });

    const paper = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Household paper', documentType: 'OTHER', visibility: 'HOUSEHOLD' }),
    });
    assert.equal((await upload(owner, paper.id, 'household.pdf')).status, 200);

    assert.equal((await call(viewer, `/api/v1/documents/${paper.id}`)).status, 200);
    assert.equal((await call(viewer, `/api/v1/documents/${paper.id}/download`)).status, 200);
    assert.equal((await call(viewer, `/api/v1/documents/${paper.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ fileName: 'Household viewer rename' }),
    })).status, 403);
    assert.equal((await upload(viewer, paper.id, 'household-viewer.pdf')).status, 403);

    assert.equal((await upload(editor, paper.id, 'household-editor.pdf')).status, 200);
    assert.equal((await ok<Doc>(owner, `/api/v1/documents/${paper.id}`)).createdByUserId, owner.user.id);
  });

  it('blocks a VIEWER role from replacing a household file', async () => {
    const owner = await register('Role Owner');
    const viewerPhone = nextPhone();
    await addMember(owner, 'Role Viewer', viewerPhone, 'SIBLING');
    const viewer = await register('Role Viewer', viewerPhone);
    const family = await ok<{ id: string }>(owner, '/api/v1/families/current');
    const memberships = await ok<{ id: string; userId: string; role: string }[]>(owner, `/api/v1/families/${family.id}/memberships`);
    const viewerMembership = memberships.find((row) => row.userId === viewer.user.id);
    assert.ok(viewerMembership);
    await ok(owner, `/api/v1/families/${family.id}/memberships/${viewerMembership.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ role: 'VIEWER' }),
    });

    const paper = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Viewer household paper', documentType: 'OTHER', visibility: 'HOUSEHOLD' }),
    });
    assert.equal((await upload(owner, paper.id, 'role-owner.pdf')).status, 200);
    assert.equal((await call(viewer, `/api/v1/documents/${paper.id}`)).status, 200);
    assert.equal((await upload(viewer, paper.id, 'role-viewer.pdf')).status, 403);
  });

  it('blocks cross-family replacement', async () => {
    const owner = await register('Family A Owner');
    const stranger = await register('Family B Owner');
    const paper = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Family A paper', documentType: 'OTHER', visibility: 'HOUSEHOLD' }),
    });
    assert.equal((await upload(owner, paper.id, 'family-a.pdf')).status, 200);
    assert.equal((await call(stranger, `/api/v1/documents/${paper.id}`)).status, 404);
    assert.equal((await upload(stranger, paper.id, 'family-b.pdf')).status, 404);
    assert.equal((await call(stranger, `/api/v1/documents/${paper.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ fileName: 'Taken' }),
    })).status, 404);
  });

  it('keeps a private document owner-only for replacement', async () => {
    const owner = await register('Private Owner');
    const memberPhone = nextPhone();
    await addMember(owner, 'Private Member', memberPhone, 'SPOUSE');
    const member = await register('Private Member', memberPhone);
    const memberProfile = (await ok<Member[]>(owner, '/api/v1/families/members')).find((row) => row.userId === member.user.id);
    assert.ok(memberProfile);
    await ok(owner, `/api/v1/families/members/${memberProfile.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ accessLevel: 4 }),
    });

    const paper = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Private paper', documentType: 'OTHER', visibility: 'PRIVATE' }),
    });
    assert.equal((await upload(owner, paper.id, 'private.pdf')).status, 200);
    assert.equal((await call(member, `/api/v1/documents/${paper.id}`)).status, 404);
    assert.equal((await upload(member, paper.id, 'private-member.pdf')).status, 404);
    assert.equal((await call(member, `/api/v1/documents/${paper.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ fileName: 'Taken private' }),
    })).status, 404);
    assert.equal((await upload(owner, paper.id, 'private-again.pdf')).status, 200);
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
