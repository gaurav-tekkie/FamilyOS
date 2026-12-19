import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { app } from './app.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string } };

before(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl?.endsWith('/familyos_test')) throw new Error('Refusing to test against a non-test database');
  execSync('npx prisma db push --skip-generate --accept-data-loss', { stdio: 'inherit', env: process.env });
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

describe('legacy instruction archive', () => {
  it('hides an archived instruction until the owner unarchives it', async () => {
    const owner = await register('Archive Owner');
    const phone = nextPhone();
    await ok(owner, '/api/v1/families/members', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Archive Member', relationship: 'SPOUSE', mobile: phone }),
    });
    const member = await register('Archive Member', phone);
    const note = await ok<{ id: string }>(owner, '/api/v1/confidential-instructions', {
      method: 'POST',
      body: JSON.stringify({ instructionTitle: 'Archive check', instructionCategory: 'FAMILY', instructionText: 'Keep this private.', releaseTrigger: 'MANUAL' }),
    });
    const guide = await ok<{ id: string }>(owner, '/api/v1/instructions', {
      method: 'POST',
      body: JSON.stringify({ title: 'Archive guide', instructionText: 'Call the school.', category: 'FAMILY' }),
    });

    await ok(owner, `/api/v1/confidential-instructions/${note.id}`, { method: 'DELETE' });
    await ok(owner, `/api/v1/instructions/${guide.id}`, { method: 'DELETE' });

    const hiddenNotes = await ok<{ id: string }[]>(owner, '/api/v1/confidential-instructions');
    const hiddenGuides = await ok<{ id: string }[]>(owner, '/api/v1/instructions');
    assert.equal(hiddenNotes.some((row) => row.id === note.id), false);
    assert.equal(hiddenGuides.some((row) => row.id === guide.id), false);

    const archivedNotes = await ok<{ id: string; isDeleted: boolean }[]>(owner, '/api/v1/confidential-instructions?includeDeleted=true');
    const archivedGuides = await ok<{ id: string; isDeleted: boolean }[]>(owner, '/api/v1/instructions?includeDeleted=true');
    assert.equal(archivedNotes.find((row) => row.id === note.id)?.isDeleted, true);
    assert.equal(archivedGuides.find((row) => row.id === guide.id)?.isDeleted, true);
    assert.equal((await ok<{ id: string }[]>(member, '/api/v1/confidential-instructions?includeDeleted=true')).some((row) => row.id === note.id), false);
    assert.equal((await call(member, `/api/v1/confidential-instructions/${note.id}/restore`, { method: 'POST' })).status, 403);

    const restoredNote = await ok<{ isDeleted: boolean; instructionText: string | null }>(owner, `/api/v1/confidential-instructions/${note.id}/restore`, { method: 'POST' });
    const restoredGuide = await ok<{ isDeleted: boolean }>(owner, `/api/v1/instructions/${guide.id}/restore`, { method: 'POST' });
    assert.equal(restoredNote.isDeleted, false);
    assert.equal(restoredNote.instructionText, 'Keep this private.');
    assert.equal(restoredGuide.isDeleted, false);
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/confidential-instructions')).some((row) => row.id === note.id), true);
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/instructions')).some((row) => row.id === guide.id), true);
  });
});

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, password }) });
}

function nextPhone() {
  phones += 1;
  return `8${String(Date.now()).slice(-8)}${phones % 10}`;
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
