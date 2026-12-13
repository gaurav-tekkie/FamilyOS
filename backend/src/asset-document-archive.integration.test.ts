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

type Auth = { accessToken: string };
type Asset = { id: string; assetType: string; isDeleted: boolean };
type Doc = { id: string; fileName: string; assetId: string | null; isDeleted: boolean };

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

describe('vault record document archive', () => {
  it('hides the uploaded file when its insurance or bank record is deleted and leaves other files', async () => {
    const owner = await register('Vault Owner');
    const insurance = await createAsset(owner, 'INSURANCE', 'Family term plan');
    const bank = await createAsset(owner, 'BANK_ACCOUNT', 'Household savings');
    const policy = await createDocument(owner, 'Policy schedule', 'INSURANCE', insurance.id);
    const statement = await createDocument(owner, 'Bank statement', 'BANKING', bank.id);
    const passport = await createDocument(owner, 'Passport', 'IDENTITY', null);

    assert.equal((await call(owner, `/api/v1/financial-assets/${insurance.id}`, { method: 'DELETE' })).status, 204);
    const afterInsurance = await ok<Doc[]>(owner, '/api/v1/documents');
    assert.equal(afterInsurance.some((document) => document.id === policy.id), false);
    assert.equal(afterInsurance.some((document) => document.id === statement.id), true);
    assert.equal(afterInsurance.some((document) => document.id === passport.id), true);

    const archived = await ok<Doc[]>(owner, '/api/v1/documents?includeDeleted=true');
    assert.equal(archived.find((document) => document.id === policy.id)?.isDeleted, true);

    await prisma.document.update({ where: { id: policy.id }, data: { isDeleted: false } });
    const leftover = await ok<Doc[]>(owner, '/api/v1/documents');
    assert.equal(leftover.some((document) => document.id === policy.id), false);
    await prisma.document.update({ where: { id: policy.id }, data: { isDeleted: true } });

    const blocked = await call(owner, `/api/v1/documents/${policy.id}/restore`, { method: 'POST' });
    assert.equal(blocked.status, 400);

    const restoredInsurance = await ok<Asset>(owner, `/api/v1/financial-assets/${insurance.id}/restore`, { method: 'POST' });
    assert.equal(restoredInsurance.isDeleted, false);
    const afterRestore = await ok<Doc[]>(owner, '/api/v1/documents');
    assert.equal(afterRestore.some((document) => document.id === policy.id), true);

    assert.equal((await call(owner, `/api/v1/financial-assets/${bank.id}`, { method: 'DELETE' })).status, 204);
    const afterBank = await ok<Doc[]>(owner, '/api/v1/documents');
    assert.equal(afterBank.some((document) => document.id === statement.id), false);
    assert.equal(afterBank.some((document) => document.id === policy.id), true);
    assert.equal(afterBank.some((document) => document.id === passport.id), true);
  });
});

async function register(fullName: string): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ fullName, mobile: nextPhone(), password }),
  });
}

async function createAsset(auth: Auth, assetType: string, assetName: string): Promise<Asset> {
  return ok<Asset>(auth, '/api/v1/financial-assets', {
    method: 'POST',
    body: JSON.stringify({ assetType, assetName }),
  });
}

async function createDocument(auth: Auth, fileName: string, documentType: string, assetId: string | null): Promise<Doc> {
  return ok<Doc>(auth, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName, documentType, assetId, isSharedWithFamily: true, storageUrl: `https://files.example/${fileName}` }),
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

function nextPhone(): string {
  phones += 1;
  return `9${String(Date.now()).slice(-8)}${phones % 10}`;
}
