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
type Family = { id: string };
type Doc = { id: string; fileName: string; createdByUserId?: string | null };
type Asset = { id: string; assetName: string; createdByUserId: string; visibility: string; familyId: string };

before(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl?.endsWith('/familyos_test')) throw new Error('Refusing to test against a non-test database');
  applyTestMigrations();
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

describe('member removal preserves personal records', () => {
  it('moves a removed member into a personal household with their own records only', async () => {
    const owner = await register('Removal Owner');
    const phone = nextPhone();
    const profile = await addMember(owner, 'Removal Spouse', phone);
    const spouse = await register('Removal Spouse', phone);
    const household = await ok<Family>(owner, '/api/v1/families/current');
    const privateDoc = await createDocument(spouse, 'Spouse private paper');
    const ownerPrivate = await createDocument(owner, 'Owner private paper');
    const shared = await createDocument(owner, 'Household paper', true);
    const account = await ok<Asset>(spouse, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Spouse account', visibility: 'PRIVATE', ownerMemberId: profile.id }),
    });
    await ok(spouse, '/api/v1/legacy-release-rules', {
      method: 'POST',
      body: JSON.stringify({ inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: false, status: 'ACTIVE' }),
    });

    assert.equal((await call(owner, `/api/v1/families/members/${profile.id}`, { method: 'DELETE' })).status, 204);

    const personal = await ok<Family>(spouse, '/api/v1/families/current');
    assert.notEqual(personal.id, household.id);
    const kept = await ok<Doc[]>(spouse, '/api/v1/documents');
    assert.equal(kept.some((document) => document.id === privateDoc.id), true);
    assert.equal(kept.some((document) => document.id === ownerPrivate.id || document.id === shared.id), false);
    const accounts = await ok<Asset[]>(spouse, '/api/v1/financial-assets');
    assert.equal(accounts.some((row) => row.id === account.id && row.createdByUserId === spouse.user.id && row.visibility === 'PRIVATE'), true);
    assert.equal((await call(spouse, `/api/v1/documents/${ownerPrivate.id}`)).status, 404);
    assert.equal((await call(owner, `/api/v1/documents/${privateDoc.id}`)).status, 404);
    assert.equal((await ok<Doc[]>(owner, '/api/v1/documents')).some((document) => document.id === privateDoc.id), false);
    const plan = await prisma.legacyReleaseRule.findFirst({ where: { familyId: household.id, ownerUserId: spouse.user.id } });
    assert.ok(plan);
    assert.equal(plan.status, 'DISABLED');
    const personalRules = await ok<{ familyId: string; status: string }[]>(spouse, '/api/v1/legacy-release-rules');
    assert.equal(personalRules.length, 1);
    assert.equal(personalRules[0]?.familyId, personal.id);
    assert.equal(personalRules[0]?.status, 'PAUSED');
    const loggedIn = await ok<Auth>(null, '/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ mobile: phone, password }) });
    assert.equal((await ok<Family>(loggedIn, '/api/v1/families/current')).id, personal.id);

    await addMember(owner, 'Removal Spouse', phone);
    assert.equal((await ok<Family>(spouse, '/api/v1/families/current')).id, household.id);
    const returned = await ok<Doc[]>(spouse, '/api/v1/documents');
    assert.equal(returned.some((document) => document.id === privateDoc.id), true);
    assert.equal((await call(owner, `/api/v1/documents/${privateDoc.id}`)).status, 404);
    const rejoined = await prisma.legacyReleaseRule.findFirst({ where: { familyId: household.id, ownerUserId: spouse.user.id } });
    assert.equal(rejoined?.status, 'DISABLED');
  });

  it('removes a member who has no personal records and a profile-only member with an assigned asset', async () => {
    const owner = await register('Empty Removal Owner');
    const phone = nextPhone();
    const linked = await addMember(owner, 'Empty Spouse', phone);
    await register('Empty Spouse', phone);
    assert.equal((await call(owner, `/api/v1/families/members/${linked.id}`, { method: 'DELETE' })).status, 204);

    const assigned = await addMember(owner, 'Assigned Profile');
    await ok(owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Assigned account', visibility: 'HOUSEHOLD', ownerMemberId: assigned.id }),
    });
    assert.equal((await call(owner, `/api/v1/families/members/${assigned.id}`, { method: 'DELETE' })).status, 204);
  });

  it('keeps owner and sole-guardian protections, and leave restore still works', async () => {
    const owner = await register('Protect Owner');
    const ownerProfile = (await ok<Member[]>(owner, '/api/v1/families/members')).find((member) => member.userId === owner.user.id);
    assert.ok(ownerProfile);
    assert.equal((await call(owner, `/api/v1/families/members/${ownerProfile.id}`, { method: 'DELETE' })).status, 403);

    const guardianPhone = nextPhone();
    await addMember(owner, 'Guardian', guardianPhone, true);
    await ok(owner, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName: 'Dependent Child', relationship: 'CHILD' }) });
    const guardian = await register('Guardian', guardianPhone);
    assert.equal((await call(guardian, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) })).status, 400);

    const leaverPhone = nextPhone();
    await addMember(owner, 'Leaver', leaverPhone);
    const leaver = await register('Leaver', leaverPhone);
    await ok(leaver, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const invite = await ok<{ joinUrl: string }>(owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) });
    const restored = await ok<{ joined: boolean }>(leaver, '/api/v1/families/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token: invite.joinUrl.split('/').pop(), choice: 'restore' }),
    });
    assert.equal(restored.joined, true);
    assert.equal((await ok<Family>(leaver, '/api/v1/families/current')).id, (await ok<Family>(owner, '/api/v1/families/current')).id);
  });
});

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }) });
}

async function addMember(auth: Auth, fullName: string, mobile?: string, isGuardian = false): Promise<Member> {
  return ok<Member>(auth, '/api/v1/families/members', {
    method: 'POST',
    body: JSON.stringify({ fullName, relationship: isGuardian ? 'PARENT' : 'SPOUSE', ...(mobile ? { mobile } : {}), ...(isGuardian ? { isGuardian: true } : {}) }),
  });
}

async function createDocument(auth: Auth, fileName: string, shared = false): Promise<Doc> {
  return ok<Doc>(auth, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName, documentType: 'OTHER', isSharedWithFamily: shared, storageUrl: `https://files.example/${fileName}` }),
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
