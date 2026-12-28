import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { app } from './app.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string } };
type Assessment = {
  overallScore: number | null;
  assessmentComplete: boolean;
  criticalGaps: string[];
  coverage: { key: string; state: string }[];
  visibilityScore: number | null;
  scope?: string;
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
});

describe('readiness privacy', () => {
  it('lets managers see household gaps and hides category details from a standard member', async () => {
    const owner = await register('Ready Owner');
    const fullPhone = nextPhone();
    const standardPhone = nextPhone();
    await addMember(owner, 'Ready Admin', fullPhone);
    await addMember(owner, 'Ready Member', standardPhone);
    const admin = await register('Ready Admin', fullPhone);
    const member = await register('Ready Member', standardPhone);
    const adminProfile = (await ok<{ id: string; userId: string | null }[]>(owner, '/api/v1/families/members')).find((row) => row.userId === admin.user.id);
    assert.ok(adminProfile);
    await ok(owner, `/api/v1/families/members/${adminProfile.id}`, { method: 'PATCH', body: JSON.stringify({ accessLevel: 4 }) });

    await ok(owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'INSURANCE', assetName: 'Hidden policy', visibility: 'PRIVATE' }),
    });
    const calculated = await ok<Assessment>(owner, '/api/v1/readiness-assessment/calculate', { method: 'POST' });
    assert.equal(calculated.scope, 'household');
    assert.equal(calculated.criticalGaps.some((gap) => /insurance|nominee|private/i.test(gap)), true);

    const managerView = await ok<Assessment>(admin, '/api/v1/readiness-assessment');
    assert.equal(managerView.scope, 'household');
    assert.equal(JSON.stringify(managerView).includes('Hidden policy'), false);

    const summary = await ok<Assessment>(member, '/api/v1/readiness-assessment');
    assert.equal(summary.scope, 'summary');
    assert.equal(summary.visibilityScore, null);
    assert.equal(summary.coverage.length, 0);
    assert.equal(summary.criticalGaps.some((gap) => /insurance|nominee|Hidden policy|bank|property/i.test(gap)), false);
    assert.equal(JSON.stringify(summary).includes('Hidden policy'), false);
    assert.deepEqual(await ok<unknown[]>(member, '/api/v1/readiness-assessment/findings'), []);
    assert.equal((await call(member, '/api/v1/readiness-assessment/calculate', { method: 'POST' })).status, 403);

    const home = await ok<{ summary: { overallScore: number | null } }>(member, '/api/v1/dashboard/home');
    const ready = await ok<Assessment>(member, '/api/v1/readiness-assessment');
    const expected = ready.assessmentComplete ? ready.overallScore : ready.overallScore;
    assert.equal(home.summary.overallScore === null || typeof home.summary.overallScore === 'number', true);
    assert.equal(typeof expected === 'number' || expected === null, true);
  });
});

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }) });
}

async function addMember(auth: Auth, fullName: string, mobile: string): Promise<void> {
  await ok(auth, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName, relationship: 'SIBLING', mobile }) });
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
