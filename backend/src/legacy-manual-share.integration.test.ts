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

describe('manual secure instruction share', () => {
  it('shares only after a password and a named recipient', async () => {
    const owner = await register('Share Owner');
    const phone = nextPhone();
    const profile = await ok<{ id: string }>(owner, '/api/v1/families/members', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Share Recipient', relationship: 'SPOUSE', mobile: phone }),
    });
    const recipient = await register('Share Recipient', phone);
    await ok(owner, '/api/v1/legacy-release-rules', {
      method: 'POST',
      body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: true, status: 'ACTIVE' }),
    });
    const note = await ok<{ id: string }>(owner, '/api/v1/confidential-instructions', {
      method: 'POST',
      body: JSON.stringify({ instructionTitle: 'Share check', instructionCategory: 'FAMILY', instructionText: 'Call the adviser.', releaseTrigger: 'MANUAL' }),
    });

    const missingPassword = await call(owner, `/api/v1/confidential-instructions/${note.id}/release`, { method: 'POST', body: JSON.stringify({}) });
    assert.equal(missingPassword.status, 401);

    const missingRecipient = await call(owner, `/api/v1/confidential-instructions/${note.id}/release`, { method: 'POST', body: JSON.stringify({ password }) });
    assert.equal(missingRecipient.status, 400);
    assert.equal((await call(recipient, `/api/v1/confidential-instructions/${note.id}`)).status, 404);

    await ok(owner, '/api/v1/legacy-release-rules/verification/recipients', {
      method: 'PUT',
      body: JSON.stringify({ subjectType: 'CONFIDENTIAL', subjectId: note.id, memberIds: [profile.id], password }),
    });
    assert.equal((await call(recipient, `/api/v1/confidential-instructions/${note.id}`)).status, 404);

    const shared = await ok<{ isReleased: boolean }>(owner, `/api/v1/confidential-instructions/${note.id}/release`, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    assert.equal(shared.isReleased, true);
    const opened = await ok<{ instructionText: string | null }>(recipient, `/api/v1/confidential-instructions/${note.id}`);
    assert.equal(opened.instructionText, 'Call the adviser.');
  });
});

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, password }) });
}

function nextPhone() {
  phones += 1;
  return `2${String(Date.now()).slice(-8)}${phones % 10}`;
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
