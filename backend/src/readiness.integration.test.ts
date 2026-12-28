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
type Doc = { id: string; fileName: string; isSharedWithFamily: boolean; visibility: string; lastReviewedAt: string | null };
type Assessment = { overallScore: number | null; scoringVersion: number; assessmentComplete: boolean; criticalGaps: string[]; visibilityScore: number | null; dimensions?: { key: string; status: string }[] };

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

describe('readiness calculation safeguards', () => {
  it('does not expose a private record and does not release Legacy information', async () => {
    const owner = await register('Owner');
    const memberPhone = nextPhone();
    await addMember(owner, 'Sibling', memberPhone);
    const member = await register('Sibling', memberPhone);
    const hidden = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Private policy', documentType: 'INSURANCE', isSharedWithFamily: false }),
    });
    const beforeGrants = await prisma.legacyReleaseGrant.count();
    const beforeCases = await prisma.legacyVerificationCase.count();
    const assessment = await ok<Assessment>(owner, '/api/v1/readiness-assessment/calculate', { method: 'POST' });
    assert.equal(assessment.scoringVersion, 3);
    assert.equal(JSON.stringify(assessment).includes('Private policy'), false);
    assert.equal((await call(member, `/api/v1/documents/${hidden.id}`)).status, 404);
    assert.equal(await prisma.legacyReleaseGrant.count(), beforeGrants);
    assert.equal(await prisma.legacyVerificationCase.count(), beforeCases);
    const history = await prisma.readinessScoreHistory.findMany({ orderBy: { calculatedAt: 'desc' }, take: 1 });
    assert.equal(history[0]?.scoringVersion, 3);
  });

  it('lets the owner confirm private access without sharing the record', async () => {
    const owner = await register('Owner');
    const memberPhone = nextPhone();
    await addMember(owner, 'Sibling', memberPhone);
    const member = await register('Sibling', memberPhone);
    const hidden = await ok<Doc>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Kept private', documentType: 'OTHER', isSharedWithFamily: false }),
    });
    const reviewed = await ok<Doc>(owner, `/api/v1/documents/${hidden.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ lastReviewedAt: new Date().toISOString() }),
    });
    assert.equal(reviewed.isSharedWithFamily, false);
    assert.equal(reviewed.visibility, 'PRIVATE');
    assert.equal(typeof reviewed.lastReviewedAt, 'string');
    assert.equal((await call(member, `/api/v1/documents/${hidden.id}`)).status, 404);
    assert.equal((await call(member, `/api/v1/documents/${hidden.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ lastReviewedAt: new Date().toISOString() }),
    })).status, 404);
    const assessment = await ok<Assessment>(owner, '/api/v1/readiness-assessment/calculate', { method: 'POST' });
    assert.equal(assessment.dimensions?.find((item) => item.key === 'visibilityScore')?.status, 'assessed');
    assert.equal(assessment.visibilityScore, 100);
  });

  it('archives, restores, and permanently deletes a finding', async () => {
    const owner = await register('Owner');
    const created = await ok<{ id: string; isDeleted: boolean }>(owner, '/api/v1/readiness-assessment/findings', {
      method: 'POST',
      body: JSON.stringify({ severity: 'HIGH', category: 'OTHER', title: 'Missing papers', finding: 'A required paper is not filed.' }),
    });
    assert.equal((await call(owner, `/api/v1/readiness-assessment/findings/${created.id}`, { method: 'DELETE' })).status, 400);
    await ok(owner, `/api/v1/readiness-assessment/findings/${created.id}/resolve`, { method: 'POST' });
    assert.equal((await call(owner, `/api/v1/readiness-assessment/findings/${created.id}`, { method: 'DELETE' })).status, 204);
    const active = await ok<{ id: string }[]>(owner, '/api/v1/readiness-assessment/findings');
    assert.equal(active.some((item) => item.id === created.id), false);
    const archived = await ok<{ id: string; isDeleted: boolean }[]>(owner, '/api/v1/readiness-assessment/findings?includeDeleted=true');
    assert.equal(archived.find((item) => item.id === created.id)?.isDeleted, true);
    const restored = await ok<{ id: string; isDeleted: boolean }>(owner, `/api/v1/readiness-assessment/findings/${created.id}/restore`, { method: 'POST' });
    assert.equal(restored.isDeleted, false);
    assert.equal((await call(owner, `/api/v1/readiness-assessment/findings/${created.id}/purge`, { method: 'POST' })).status, 404);
    await ok(owner, `/api/v1/readiness-assessment/findings/${created.id}/resolve`, { method: 'POST' });
    assert.equal((await call(owner, `/api/v1/readiness-assessment/findings/${created.id}`, { method: 'DELETE' })).status, 204);
    assert.equal((await call(owner, `/api/v1/readiness-assessment/findings/${created.id}/purge`, { method: 'POST' })).status, 204);
    const remaining = await ok<{ id: string }[]>(owner, '/api/v1/readiness-assessment/findings?includeDeleted=true');
    assert.equal(remaining.some((item) => item.id === created.id), false);
  });
});

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }),
  });
}

async function addMember(auth: Auth, fullName: string, mobile: string): Promise<Member> {
  return ok<Member>(auth, '/api/v1/families/members', {
    method: 'POST',
    body: JSON.stringify({ fullName, relationship: 'SIBLING', mobile }),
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
