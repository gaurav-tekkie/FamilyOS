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
type Doc = { id: string; fileName: string; visibility: string };
type Home = { documents: { id: string; fileName: string }[] };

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
});

describe('vault visibility', () => {
  it('uses stored visibility for private, shared, household, and historical legacy records', async () => {
    const owner = await register('Visibility Owner');
    const phone = nextPhone();
    await ok(owner, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName: 'Visibility Member', relationship: 'SIBLING', mobile: phone }) });
    const member = await register('Visibility Member', phone);
    const memberProfile = (await ok<{ id: string; userId: string | null }[]>(owner, '/api/v1/families/members')).find((row) => row.userId === member.user.id);
    assert.ok(memberProfile);

    const privateDoc = await createDocument(owner, 'Private paper', 'PRIVATE');
    const householdDoc = await createDocument(owner, 'Household paper', 'HOUSEHOLD');
    const sharedDoc = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({
        fileName: 'Named paper',
        documentType: 'OTHER',
        visibility: 'SHARED',
        sharedWithUserIds: [member.user.id],
        storageUrl: 'https://files.example/named.pdf',
      }),
    });
    const legacyDoc = await createDocument(owner, 'Older paper', 'PRIVATE');
    await prisma.document.update({ where: { id: legacyDoc.id }, data: { visibility: 'LEGACY', isSharedWithFamily: true } });

    assert.equal((await call(member, `/api/v1/documents/${privateDoc.id}`)).status, 404);
    assert.equal((await ok<Doc>(member, `/api/v1/documents/${householdDoc.id}`)).id, householdDoc.id);
    assert.equal((await ok<Doc>(member, `/api/v1/documents/${sharedDoc.id}`)).id, sharedDoc.id);
    assert.equal((await call(member, `/api/v1/documents/${legacyDoc.id}`)).status, 404);
    assert.equal((await ok<Doc>(owner, `/api/v1/documents/${legacyDoc.id}`)).visibility, 'LEGACY');

    const home = await ok<Home>(member, '/api/v1/dashboard/home');
    assert.equal(home.documents.some((document) => document.id === privateDoc.id), false);
    assert.equal(home.documents.some((document) => document.id === householdDoc.id), true);
    assert.equal(home.documents.some((document) => document.id === legacyDoc.id), false);

    await prisma.$executeRaw`UPDATE documents SET is_shared_with_family = true WHERE id = ${privateDoc.id}::uuid`;
    assert.equal((await call(member, `/api/v1/documents/${privateDoc.id}`)).status, 404);
    const homeAfterBoolean = await ok<Home>(member, '/api/v1/dashboard/home');
    assert.equal(homeAfterBoolean.documents.some((document) => document.id === privateDoc.id), false);
  });
});

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }) });
}

async function createDocument(auth: Auth, fileName: string, visibility: 'PRIVATE' | 'HOUSEHOLD'): Promise<Doc> {
  return ok<Doc>(auth, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName, documentType: 'OTHER', visibility, storageUrl: `https://files.example/${fileName}` }),
  });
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
