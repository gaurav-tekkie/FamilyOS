import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { app } from './app.js';
import { prisma } from './config/prisma.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string; fullName: string } };
type Member = { id: string; fullName: string; userId: string | null };
type Doc = { id: string; fileName: string; isDeleted: boolean; ownerMemberId: string | null; uploadedById: string | null; isSharedWithFamily: boolean };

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
  execSync('npx prisma db push --skip-generate --accept-data-loss', { stdio: 'inherit', env: process.env });
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const address = server.address() as AddressInfo;
  base = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  await prisma.$disconnect();
});

describe('member document archive', () => {
  it('lets a member archive only documents they own and keeps rejected documents', async () => {
    const owner = await register('Archive Owner');
    const phone = nextPhone();
    await addMember(owner, 'Archive Member', phone);
    const member = await register('Archive Member', phone);
    const profiles = await ok<Member[]>(owner, '/api/v1/families/members');
    const ownerProfile = profiles.find((profile) => profile.userId === owner.user.id);
    const memberProfile = profiles.find((profile) => profile.userId === member.user.id);
    assert.ok(ownerProfile);
    assert.ok(memberProfile);

    const familyDocument = await createDocument(owner, 'Family Home Loan', true);
    const memberDocument = await createDocument(owner, 'Member Term Plan', true);
    await ok(owner, `/api/v1/documents/${memberDocument.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ ownerMemberId: memberProfile.id }),
    });
    const ownerDocument = await createDocument(owner, 'Owner Bank Account', true);
    await ok(owner, `/api/v1/documents/${ownerDocument.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ ownerMemberId: ownerProfile.id }),
    });

    const rejectedFamily = await call(member, `/api/v1/documents/${familyDocument.id}`, { method: 'DELETE' });
    assert.equal(rejectedFamily.status, 403);
    assert.match(detail(rejectedFamily.body), /created this record/i);
    const rejectedOwner = await call(member, `/api/v1/documents/${ownerDocument.id}`, { method: 'DELETE' });
    assert.equal(rejectedOwner.status, 403);
    assert.match(detail(rejectedOwner.body), /created this record/i);

    const stillThere = await ok<Doc[]>(member, '/api/v1/documents');
    assert.equal(stillThere.some((document) => document.id === familyDocument.id), true);
    assert.equal(stillThere.some((document) => document.id === ownerDocument.id), true);

    assert.equal((await call(member, `/api/v1/documents/${memberDocument.id}`, { method: 'DELETE' })).status, 403);
    assert.equal((await call(owner, `/api/v1/documents/${memberDocument.id}`, { method: 'DELETE' })).status, 204);
    const afterDelete = await ok<Doc[]>(member, '/api/v1/documents');
    assert.equal(afterDelete.some((document) => document.id === memberDocument.id), false);
    const archived = await ok<Doc[]>(owner, '/api/v1/documents?includeDeleted=true');
    assert.equal(archived.find((document) => document.id === memberDocument.id)?.isDeleted, true);

    const restored = await ok<Doc>(owner, `/api/v1/documents/${memberDocument.id}/restore`, { method: 'POST' });
    assert.equal(restored.isDeleted, false);
    assert.equal((await ok<Doc[]>(member, '/api/v1/documents')).some((document) => document.id === memberDocument.id), true);

    const uploadedByMember = await createDocument(owner, 'Uploaded Before Handoff', true);
    await ok(owner, `/api/v1/families/members/${memberProfile.id}`, { method: 'PATCH', body: JSON.stringify({ accessLevel: 4 }) });
    await ok(owner, '/api/v1/family/transfer-ownership', { method: 'POST', body: JSON.stringify({ userId: member.user.id }) });
    assert.equal((await call(owner, `/api/v1/documents/${uploadedByMember.id}`, { method: 'DELETE' })).status, 204);
    const kept = await ok<Doc[]>(member, '/api/v1/documents?includeDeleted=true');
    const handed = kept.find((document) => document.id === uploadedByMember.id);
    assert.equal(handed?.uploadedById, owner.user.id);
    assert.equal(handed?.isDeleted, true);
    assert.equal(handed?.ownerMemberId, ownerProfile.id);
  });

  it('keeps an archived personal document available after rejoining', async () => {
    const owner = await register('Away Archive Owner');
    const phone = nextPhone();
    await addMember(owner, 'Away Archive Member', phone);
    const member = await register('Away Archive Member', phone);
    await ok(member, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const document = await createDocument(member, 'Personal deed', false);
    const account = await ok<{ id: string }>(member, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Personal account', visibility: 'PRIVATE' }),
    });
    const invite = await ok<{ joinUrl: string }>(owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) });
    await ok(member, '/api/v1/families/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token: invite.joinUrl.split('/').pop(), choice: 'restore' }),
    });

    await ok(member, `/api/v1/documents/${document.id}`, { method: 'DELETE' });
    assert.equal((await ok<Doc[]>(member, '/api/v1/documents')).some((row) => row.id === document.id), false);
    const archived = await ok<Doc[]>(member, '/api/v1/documents?includeDeleted=true');
    assert.equal(archived.find((row) => row.id === document.id)?.isDeleted, true);
    assert.equal((await ok<Doc[]>(owner, '/api/v1/documents?includeDeleted=true')).some((row) => row.id === document.id), false);
    const restored = await ok<Doc>(member, `/api/v1/documents/${document.id}/restore`, { method: 'POST' });
    assert.equal(restored.isDeleted, false);

    await ok(member, `/api/v1/financial-assets/${account.id}`, { method: 'DELETE' });
    const archivedAssets = await ok<{ id: string; isDeleted: boolean }[]>(member, '/api/v1/financial-assets?includeDeleted=true');
    assert.equal(archivedAssets.find((row) => row.id === account.id)?.isDeleted, true);
    assert.equal((await ok<{ id: string }[]>(member, '/api/v1/financial-assets')).some((row) => row.id === account.id), false);
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/financial-assets?includeDeleted=true')).some((row) => row.id === account.id), false);
  });
});

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ fullName, mobile, password }),
  });
}

async function addMember(auth: Auth, fullName: string, mobile: string): Promise<Member> {
  return ok<Member>(auth, '/api/v1/families/members', {
    method: 'POST',
    body: JSON.stringify({ fullName, relationship: 'SPOUSE', mobile }),
  });
}

async function createDocument(auth: Auth, fileName: string, isSharedWithFamily: boolean): Promise<Doc> {
  return ok<Doc>(auth, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName, documentType: 'OTHER', isSharedWithFamily, storageUrl: `https://files.example/${fileName}` }),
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
  if (init.body && !headers.has('content-type')) headers.set('content-type', 'application/json');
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

function detail(body: unknown): string {
  if (body && typeof body === 'object' && 'detail' in body) return String((body as { detail: unknown }).detail);
  return '';
}

function nextPhone(): string {
  phones += 1;
  return `8${String(Date.now()).slice(-8)}${phones % 10}`;
}
