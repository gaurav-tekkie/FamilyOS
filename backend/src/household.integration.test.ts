import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { syncVisibleCache } from './modules/documents/visibility-cache.js';
import { familyRepository } from './modules/families/index.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; refreshToken: string; user: { id: string; fullName: string } };
type Member = { id: string; fullName: string; relationship: string; mobile: string | null; isGuardian: boolean; isExecutor: boolean; accessLevel: number; userId: string | null; isOwner?: boolean };
type Doc = { id: string; fileName: string; isSharedWithFamily: boolean; uploadedById: string | null };
type Membership = { id: string; userId: string; role: string; familyId: string };
type Family = { id: string; familyName: string };
type Notice = { title: string; message: string; userId: string | null };
type LeaveResult = { familyId: string; familyName: string; previousFamilyId: string };
type LeaveImpact = { memberCount: number; sharedMemberCount: number; canLeave: boolean; canDissolve?: boolean; role?: string };
type AuditEvent = { eventType: string; message: string; familyId: string };
type Citation = { title: string; entityType: string };
type VaultAccount = { id: string; familyId: string; createdByUserId: string; visibility: string; sharedWith: { userId: string }[] };
type StoredPaper = { id: string; storageUrl: string; assetId: string | null };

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
  const constrained = new pg.Client({ connectionString: databaseUrl });
  await constrained.connect();
  await constrained.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_family_memberships_one_owner
    ON family_memberships (family_id)
    WHERE role = 'OWNER'
  `);
  await constrained.end();
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  const address = server.address() as AddressInfo;
  base = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  if (!server) return;
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe('household linking and vault sharing', () => {
  it('creates one owned family with one member on first registration', async () => {
    const owner = await register('Asha Owner');
    const family = await ok<Family>(owner, '/api/v1/families/current');
    const members = await ok<Member[]>(owner, '/api/v1/families/members');
    const memberships = await ok<Membership[]>(owner, `/api/v1/families/${family.id}/memberships`);
    const families = await ok<Family[]>(owner, '/api/v1/families');
    assert.equal(families.length, 1);
    assert.equal(family.id.length > 0, true);
    assert.equal(members.length, 1);
    assert.equal(members[0]?.relationship, 'SELF');
    assert.equal(members[0]?.userId, owner.user.id);
    assert.equal(members[0]?.isOwner, true);
    assert.equal(memberships.some((item) => item.role === 'OWNER' && item.userId === owner.user.id), true);
  });

  it('keeps the household owner marked even when that profile is not SELF', async () => {
    const owner = await register('Ranked Owner');
    const spouse = await addMember(owner, { fullName: 'Ranked Spouse', relationship: 'SPOUSE', mobile: nextPhone() });
    const before = await ok<(Member & { isOwner: boolean })[]>(owner, '/api/v1/families/members');
    const ownerProfile = before.find((member) => member.userId === owner.user.id);
    assert.ok(ownerProfile);
    assert.equal(ownerProfile.isOwner, true);
    assert.equal(before.find((member) => member.id === spouse.id)?.isOwner, false);
    await prisma.familyMember.update({ where: { id: ownerProfile.id }, data: { relationship: 'PARENT' } });
    const after = await ok<(Member & { isOwner: boolean; relationship: string })[]>(owner, '/api/v1/families/members');
    const ranked = after.find((member) => member.id === ownerProfile.id);
    assert.equal(ranked?.relationship, 'PARENT');
    assert.equal(ranked?.isOwner, true);
  });

  it('saves spouse, child, dependent, parent, and guardian without duplicates', async () => {
    const owner = await register('Household Owner');
    const spousePhone = nextPhone();
    const childPhone = nextPhone();
    const spouse = await addMember(owner, { fullName: 'Spouse Jo', relationship: 'SPOUSE', mobile: spousePhone });
    const child = await addMember(owner, { fullName: 'Child Sam', relationship: 'CHILD', mobile: childPhone });
    const dependent = await addMember(owner, { fullName: 'Dependent No Phone', relationship: 'CHILD' });
    const parent = await addMember(owner, { fullName: 'Parent Lee', relationship: 'PARENT' });
    const guardian = await addMember(owner, { fullName: 'Guardian Kim', relationship: 'OTHER', isGuardian: true });
    assert.equal(spouse.relationship, 'SPOUSE');
    assert.equal(spouse.mobile, spousePhone);
    assert.equal(child.relationship, 'CHILD');
    assert.equal(child.mobile, childPhone);
    assert.equal(dependent.mobile, null);
    assert.equal(parent.relationship, 'PARENT');
    assert.equal(guardian.relationship, 'OTHER');
    assert.equal(guardian.isGuardian, true);
    const duplicate = await call(owner, '/api/v1/families/members', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Spouse Again', relationship: 'SPOUSE', mobile: spousePhone }),
    });
    assert.equal(duplicate.status, 409);
    const duplicateDependent = await call(owner, '/api/v1/families/members', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Dependent No Phone', relationship: 'CHILD' }),
    });
    assert.equal(duplicateDependent.status, 409);
    const members = await ok<Member[]>(owner, '/api/v1/families/members');
    assert.equal(members.length, 6);
  });

  it('matches an existing spouse on registration and keeps the same family', async () => {
    const owner = await register('Match Owner');
    const family = await ok<Family>(owner, '/api/v1/families/current');
    const spousePhone = nextPhone();
    await addMember(owner, { fullName: 'Match Spouse', relationship: 'SPOUSE', mobile: spousePhone });
    const shared = await createDocument(owner, 'Shared Will', 'LEGAL', true);
    await createDocument(owner, 'Private Deed', 'PROPERTY', false);
    const spouse = await register('Match Spouse', spousePhone);
    const spouseFamily = await ok<Family>(spouse, '/api/v1/families/current');
    const families = await ok<Family[]>(spouse, '/api/v1/families');
    const members = await ok<Member[]>(spouse, '/api/v1/families/members');
    const visible = await ok<Doc[]>(spouse, '/api/v1/documents');
    assert.equal(families.length, 1);
    assert.equal(spouseFamily.id, family.id);
    assert.equal(members.find((member) => member.fullName === 'Match Spouse')?.relationship, 'SPOUSE');
    assert.equal(members.some((member) => member.userId === owner.user.id), true);
    assert.equal(members.some((member) => member.userId === spouse.user.id), true);
    assert.deepEqual(visible.map((document) => document.fileName), [shared.fileName]);
  });

  it('shows both people in one family and updates the count when a member is removed', async () => {
    const owner = await register('Count Owner');
    const phone = nextPhone();
    const spouseProfile = await addMember(owner, { fullName: 'Count Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Count Spouse', phone);
    const family = await ok<Family>(owner, '/api/v1/families/current');
    const spouseFamily = await ok<Family>(spouse, '/api/v1/families/current');
    assert.equal(spouseFamily.id, family.id);
    const beforeRemove = await ok<Member[]>(owner, '/api/v1/families/members');
    assert.equal(beforeRemove.length, 2);
    assert.equal(beforeRemove.some((member) => member.fullName === 'Count Owner' || member.userId === owner.user.id), true);
    assert.equal(beforeRemove.some((member) => member.fullName === 'Count Spouse'), true);
    const removed = await call(owner, `/api/v1/families/members/${spouseProfile.id}`, { method: 'DELETE' });
    assert.equal(removed.status, 204);
    const afterRemove = await ok<Member[]>(owner, '/api/v1/families/members');
    assert.equal(afterRemove.length, 1);
    const personal = await ok<Family>(spouse, '/api/v1/families/current');
    assert.notEqual(personal.id, family.id);
    assert.deepEqual(await ok<Doc[]>(spouse, '/api/v1/documents'), []);
  });

  it('keeps private documents with the owner until they are explicitly shared', async () => {
    const owner = await register('Vault Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Vault Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Vault Spouse', phone);
    const first = await createDocument(owner, 'Document 1', 'IDENTITY', false);
    const second = await createDocument(owner, 'Document 2', 'LEGAL', false);
    const third = await createDocument(owner, 'Document 3', 'MEDICAL', false);
    assert.equal(first.uploadedById, owner.user.id);
    assert.deepEqual((await ok<Doc[]>(owner, '/api/v1/documents')).map((document) => document.fileName).sort(), ['Document 1', 'Document 2', 'Document 3']);
    assert.deepEqual(await ok<Doc[]>(spouse, '/api/v1/documents'), []);

    await share(owner, first.id, true);
    assert.deepEqual((await ok<Doc[]>(spouse, '/api/v1/documents')).map((document) => document.id), [first.id]);
    assert.equal((await call(spouse, `/api/v1/documents/${second.id}`)).status, 404);
    assert.equal((await call(spouse, `/api/v1/documents/${third.id}`)).status, 404);
    assert.equal((await ok<Doc[]>(owner, '/api/v1/documents')).length, 3);

    await share(owner, third.id, true);
    assert.deepEqual((await ok<Doc[]>(spouse, '/api/v1/documents')).map((document) => document.fileName).sort(), ['Document 1', 'Document 3']);

    await share(owner, first.id, false);
    assert.deepEqual((await ok<Doc[]>(spouse, '/api/v1/documents')).map((document) => document.id), [third.id]);
    assert.equal((await call(spouse, `/api/v1/documents/${first.id}`)).status, 404);
    assert.equal((await call(spouse, `/api/v1/documents/${first.id}/download`)).status, 404);

    const ownerNotices = await ok<Notice[]>(owner, '/api/v1/notifications');
    const spouseNotices = await ok<Notice[]>(spouse, '/api/v1/notifications');
    assert.equal(ownerNotices.some((notice) => notice.title === 'Document shared'), true);
    assert.equal(ownerNotices.some((notice) => notice.title === 'Document unshared'), true);
    assert.equal(spouseNotices.some((notice) => notice.title === 'A document was shared with you'), true);
    assert.equal(spouseNotices.some((notice) => notice.title === 'Document access removed'), true);

    const home = await ok<{ summary: { documentCount: number } }>(spouse, '/api/v1/dashboard/home');
    const ownerHome = await ok<{ summary: { documentCount: number } }>(owner, '/api/v1/dashboard/home');
    const metrics = await ok<{ documentCount: number }[]>(spouse, '/api/v1/dashboard/vault-metrics');
    assert.equal(home.summary.documentCount, 1);
    assert.equal(ownerHome.summary.documentCount, 3);
    assert.equal(metrics.reduce((sum, metric) => sum + metric.documentCount, 0), 1);

    const privateSearch = await ok<{ citations: Citation[] }>(spouse, '/api/v1/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ query: 'Document 2' }),
    });
    const ownerSearch = await ok<{ citations: Citation[] }>(owner, '/api/v1/ai/ask', {
      method: 'POST',
      body: JSON.stringify({ query: 'Document 2' }),
    });
    assert.equal(privateSearch.citations.some((citation) => citation.title === 'Document 2'), false);
    assert.equal(ownerSearch.citations.some((citation) => citation.title === 'Document 2'), true);

    const loggedIn = await login(phone);
    assert.deepEqual((await ok<Doc[]>(loggedIn, '/api/v1/documents')).map((document) => document.fileName), ['Document 3']);
    const refreshed = await ok<Auth>(null, '/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: loggedIn.refreshToken }),
    });
    assert.deepEqual((await ok<Doc[]>(token(refreshed), '/api/v1/documents')).map((document) => document.fileName), ['Document 3']);
  });

  it('shows a document shared before the spouse registers and hides the others', async () => {
    const owner = await register('Early Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Early Spouse', relationship: 'SPOUSE', mobile: phone });
    const shared = await createDocument(owner, 'Early Shared', 'IDENTITY', true);
    await createDocument(owner, 'Early Private', 'LEGAL', false);
    const spouse = await register('Early Spouse', phone);
    const visible = await ok<Doc[]>(spouse, '/api/v1/documents');
    assert.deepEqual(visible.map((document) => document.id), [shared.id]);
  });

  it('rejects cross-family access, missing tokens, and guessed ids', async () => {
    const alpha = await register('Family Alpha');
    const beta = await register('Family Beta');
    const alphaFamily = await ok<Family>(alpha, '/api/v1/families/current');
    const betaFamily = await ok<Family>(beta, '/api/v1/families/current');
    const document = await createDocument(alpha, 'Alpha Secret', 'LEGAL', true);
    assert.notEqual(alphaFamily.id, betaFamily.id);
    assert.equal((await call(beta, `/api/v1/families/${alphaFamily.id}/members`)).status, 404);
    assert.equal((await call(beta, `/api/v1/families/${alphaFamily.id}/documents`)).status, 404);
    assert.equal((await call(beta, `/api/v1/families/${alphaFamily.id}/documents/${document.id}`)).status, 404);
    assert.equal((await call(beta, `/api/v1/documents/${document.id}`)).status, 404);
    assert.equal((await call(null, '/api/v1/documents')).status, 401);
    assert.equal((await call(null, '/api/v1/families/current')).status, 401);
    assert.equal((await call(null, '/api/v1/families/members')).status, 401);
    assert.equal((await call(alpha, '/api/v1/documents/00000000-0000-4000-8000-000000000000')).status, 404);
    assert.equal((await call(alpha, '/api/v1/families/00000000-0000-4000-8000-000000000000/documents')).status, 404);
  });

  it('recalculates access after leaving, removal, re-adding, transfer, and owner deletion', async () => {
    const owner = await register('Edge Owner');
    const phone = nextPhone();
    const profile = await addMember(owner, { fullName: 'Edge Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Edge Spouse', phone);
    const shared = await createDocument(owner, 'Edge Shared', 'IDENTITY', true);
    await createDocument(owner, 'Edge Private', 'LEGAL', false);
    assert.deepEqual((await ok<Doc[]>(spouse, '/api/v1/documents')).map((document) => document.id), [shared.id]);

    assert.equal((await call(owner, `/api/v1/families/members/${profile.id}`, { method: 'DELETE' })).status, 204);
    const removedHome = await ok<Family>(spouse, '/api/v1/families/current');
    assert.notEqual(removedHome.id, (await ok<Family>(owner, '/api/v1/families/current')).id);
    assert.equal((await call(spouse, `/api/v1/documents/${shared.id}`)).status, 404);
    await addMember(owner, { fullName: 'Edge Spouse', relationship: 'SPOUSE', mobile: phone });
    assert.equal((await ok<Family>(spouse, '/api/v1/families/current')).id, (await ok<Family>(owner, '/api/v1/families/current')).id);
    assert.deepEqual((await ok<Doc[]>(spouse, '/api/v1/documents')).map((document) => document.fileName), ['Edge Shared']);

    const family = await ok<Family>(owner, '/api/v1/families/current');
    const memberships = await ok<Membership[]>(owner, `/api/v1/families/${family.id}/memberships`);
    const spouseMembership = memberships.find((item) => item.userId === spouse.user.id);
    const ownerMembership = memberships.find((item) => item.userId === owner.user.id);
    assert.ok(spouseMembership && ownerMembership);
    await makeFullAccess(owner, spouse.user.id);
    assert.equal((await call(owner, `/api/v1/families/${family.id}/memberships/${spouseMembership.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'OWNER' }) })).status, 200);
    assert.equal((await call(owner, `/api/v1/families/${family.id}/memberships/${ownerMembership.id}`, { method: 'PATCH', body: JSON.stringify({ role: 'MEMBER' }) })).status, 200);
    assert.deepEqual((await ok<Doc[]>(spouse, '/api/v1/documents')).map((document) => document.fileName), ['Edge Shared']);
    assert.deepEqual((await ok<Doc[]>(owner, '/api/v1/documents')).map((document) => document.fileName), ['Edge Private', 'Edge Shared']);

    const doomed = await register('Doomed Owner');
    const doomedPhone = nextPhone();
    await addMember(doomed, { fullName: 'Surviving Spouse', relationship: 'SPOUSE', mobile: doomedPhone });
    const survivor = await register('Surviving Spouse', doomedPhone);
    const kept = await createDocument(doomed, 'Kept Shared', 'IDENTITY', true);
    await createDocument(doomed, 'Kept Private', 'LEGAL', false);
    assert.equal((await call(doomed, '/api/v1/auth/me', { method: 'DELETE' })).status, 204);
    assert.equal((await call(doomed, '/api/v1/documents')).status, 401);
    assert.deepEqual((await ok<Doc[]>(survivor, '/api/v1/documents')).map((document) => document.id), [kept.id]);
  });

  it('moves an existing account into the family that saved their phone', async () => {
    const phone = nextPhone();
    const spouse = await register('Later Spouse', phone);
    const own = await ok<Family>(spouse, '/api/v1/families/current');
    const owner = await register('Later Owner');
    await addMember(owner, { fullName: 'Later Spouse', relationship: 'SPOUSE', mobile: phone });
    const linked = await ok<Member[]>(owner, '/api/v1/families/members');
    assert.equal(linked.some((member) => member.fullName === 'Later Spouse' && member.userId === spouse.user.id), true);
    await prisma.familyMember.updateMany({ where: { mobile: phone, relationship: 'SPOUSE' }, data: { linkEnabled: false, userId: null } });
    const spouseFamily = await ok<Family>(spouse, '/api/v1/families/current');
    const ownerFamily = await ok<Family>(owner, '/api/v1/families/current');
    const families = await ok<Family[]>(spouse, '/api/v1/families');
    assert.equal(spouseFamily.id, ownerFamily.id);
    assert.notEqual(spouseFamily.id, own.id);
    assert.equal(families.length, 1);
    const beforeLogin = await ok<Member[]>(owner, '/api/v1/families/members');
    assert.equal(beforeLogin.some((member) => member.fullName === 'Later Spouse' && member.userId === spouse.user.id), false);
    await login(phone);
    const members = await ok<Member[]>(owner, '/api/v1/families/members');
    assert.equal(members.some((member) => member.fullName === 'Later Spouse' && member.userId === spouse.user.id), true);
  });

  it('keeps one family when the spouse phone includes a country code and a second family is requested', async () => {
    const phone = nextPhone();
    const spouse = await register('Coded Spouse', phone);
    const owner = await register('Coded Owner');
    const added = await addMember(owner, { fullName: 'Coded Spouse', relationship: 'SPOUSE', mobile: `+91 ${phone}` });
    assert.equal(added.mobile, phone);
    const created = await call(spouse, '/api/v1/families', { method: 'POST', body: JSON.stringify({ familyName: 'Split family' }) });
    assert.equal(created.status, 201);
    const spouseFamily = await ok<Family>(spouse, '/api/v1/families/current');
    const ownerFamily = await ok<Family>(owner, '/api/v1/families/current');
    const signedIn = await login(phone);
    const afterLogin = await ok<Family>(signedIn, '/api/v1/families/current');
    assert.equal(spouseFamily.id, ownerFamily.id);
    assert.equal(afterLogin.id, ownerFamily.id);
    assert.notEqual(spouseFamily.familyName, 'Split family');
    assert.equal((await ok<Family[]>(spouse, '/api/v1/families')).length, 1);
  });

  it('keeps full access after a member was a designated trustee', async () => {
    const owner = await register('Access Owner');
    const spouse = await addMember(owner, { fullName: 'Access Spouse', relationship: 'SPOUSE', mobile: nextPhone() });
    const trustee = await ok<Member>(owner, `/api/v1/families/members/${spouse.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ accessLevel: 2, isExecutor: true }),
    });
    assert.equal(trustee.accessLevel, 2);
    assert.equal(trustee.isExecutor, true);
    const full = await ok<Member>(owner, `/api/v1/families/members/${spouse.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ accessLevel: 4, isExecutor: true }),
    });
    assert.equal(full.accessLevel, 4);
    assert.equal(full.isExecutor, false);
  });

  it('lets a deleted mobile number register again', async () => {
    const phone = nextPhone();
    const first = await register('Deleted Person', phone);
    assert.equal((await call(first, '/api/v1/auth/me', { method: 'DELETE' })).status, 204);
    const oldLogin = await call(null, '/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ mobile: phone, password }) });
    assert.equal(oldLogin.status, 401);
    const second = await register('Deleted Person', phone);
    assert.notEqual(second.user.id, first.user.id);
    const signedIn = await login(phone);
    assert.equal(signedIn.user.id, second.user.id);
  });
});

describe('leave family', () => {
  it('creates a new family, removes shared access, and keeps personal records', async () => {
    const owner = await register('Leave Owner');
    const phone = nextPhone();
    const profile = await addMember(owner, { fullName: 'Leave Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Leave Spouse', phone);
    const original = await ok<Family>(owner, '/api/v1/families/current');
    const shared = await createDocument(owner, 'Leave Shared', 'IDENTITY', true);
    const personal = await createDocument(owner, 'Leave Personal', 'LEGAL', false);
    await ok(owner, `/api/v1/documents/${personal.id}`, { method: 'PATCH', body: JSON.stringify({ ownerMemberId: profile.id, isSharedWithFamily: false }) });
    assert.equal((await call(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'STAY' }) })).status, 400);

    const left = await ok<LeaveResult>(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    assert.notEqual(left.familyId, original.id);
    assert.equal((await ok<Family>(spouse, '/api/v1/families/current')).id, left.familyId);
    const memberships = await ok<Membership[]>(spouse, `/api/v1/families/${left.familyId}/memberships`);
    assert.equal(memberships.find((item) => item.userId === spouse.user.id)?.role, 'OWNER');
    const kept = await ok<Doc[]>(spouse, '/api/v1/documents');
    assert.deepEqual(kept.map((document) => document.fileName), ['Leave Personal']);
    assert.equal(kept[0].uploadedById, owner.user.id);
    assert.equal((await ok<Doc[]>(owner, '/api/v1/documents')).some((document) => document.id === shared.id), true);
    assert.equal((await ok<Doc[]>(owner, '/api/v1/documents')).some((document) => document.id === personal.id), false);
    assert.equal((await ok<Member[]>(owner, '/api/v1/families/members')).some((member) => member.id === profile.id), false);
  });

  it('blocks an owner from leaving while other members exist', async () => {
    const owner = await register('Blocked Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Blocked Spouse', relationship: 'SPOUSE', mobile: phone });
    await register('Blocked Spouse', phone);
    const impact = await ok<LeaveImpact>(owner, '/api/v1/family/leave-impact');
    assert.equal(impact.canLeave, false);
    assert.equal(impact.canDissolve, true);
    const response = await call(owner, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    assert.equal(response.status, 400);
    assert.match(detail(response.body), /You must transfer ownership before leaving this family/i);
    assert.equal((await ok<Family>(owner, '/api/v1/families/current')).familyName.includes('Blocked Owner'), true);
  });

  it('lists a spouse by name even before that person has an account', async () => {
    const owner = await register('Named Owner');
    const profile = await addMember(owner, { fullName: 'Named Spouse', relationship: 'SPOUSE', mobile: nextPhone() });
    await ok(owner, `/api/v1/families/members/${profile.id}`, { method: 'PATCH', body: JSON.stringify({ accessLevel: 4 }) });
    await addMember(owner, { fullName: 'Named Child', relationship: 'CHILD' });
    const impact = await ok<LeaveImpact & { eligibleOwners: { memberId: string | null; fullName: string; label: string; hasAccount: boolean }[] }>(owner, '/api/v1/family/leave-impact');
    const spouse = impact.eligibleOwners.find((person) => person.fullName === 'Named Spouse');
    assert.ok(spouse);
    assert.equal(spouse.memberId, profile.id);
    assert.equal(spouse.label, 'Spouse');
    assert.equal(spouse.hasAccount, false);
    assert.equal(impact.eligibleOwners.some((person) => person.fullName === 'Named Child'), false);
    const response = await call(owner, '/api/v1/family/transfer-ownership', { method: 'POST', body: JSON.stringify({ memberId: profile.id }) });
    assert.equal(response.status, 400);
    assert.match(detail(response.body), /Named Spouse must sign up/);
  });

  it('keeps the family photo with the household after ownership moves', async () => {
    const gaurav = await register('Photo Owner');
    const parulPhone = nextPhone();
    const rohanPhone = nextPhone();
    await addMember(gaurav, { fullName: 'Photo Spouse', relationship: 'SPOUSE', mobile: parulPhone });
    await addMember(gaurav, { fullName: 'Photo Child', relationship: 'CHILD', mobile: rohanPhone });
    const parul = await register('Photo Spouse', parulPhone);
    const rohan = await register('Photo Child', rohanPhone);
    await makeFullAccess(gaurav, parul.user.id);
    const family = await ok<Family>(gaurav, '/api/v1/families/current');

    assert.equal((await uploadFamilyPhoto(gaurav)).status, 204);
    assert.equal((await call(gaurav, '/api/v1/families/current/card-photo')).status, 200);

    await ok(gaurav, '/api/v1/family/transfer-ownership', { method: 'POST', body: JSON.stringify({ userId: parul.user.id }) });
    const memberships = await ok<Membership[]>(parul, `/api/v1/families/${family.id}/memberships`);
    assert.equal(memberships.find((item) => item.userId === parul.user.id)?.role, 'OWNER');
    assert.equal(memberships.find((item) => item.userId === gaurav.user.id)?.role, 'ADMIN');

    assert.equal((await uploadFamilyPhoto(gaurav)).status, 204);
    assert.equal((await uploadFamilyPhoto(rohan)).status, 403);
    assert.equal((await uploadFamilyPhoto(parul)).status, 204);
    assert.equal((await call(parul, '/api/v1/families/current/card-photo')).status, 200);
  });

  it('lets the owner transfer ownership and stay in the same family', async () => {
    const owner = await register('Handoff Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Handoff Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Handoff Spouse', phone);
    await makeFullAccess(owner, spouse.user.id);
    const family = await ok<Family>(owner, '/api/v1/families/current');
    const record = await createDocument(owner, 'Handoff Record', 'LEGAL', false);
    const impact = await ok<LeaveImpact & { role: string; eligibleOwners: { userId: string; label: string }[] }>(owner, '/api/v1/family/leave-impact');
    assert.equal(impact.role, 'OWNER');
    assert.equal(impact.eligibleOwners.some((person) => person.userId === spouse.user.id && person.label === 'Spouse'), true);
    assert.equal((await call(spouse, '/api/v1/family/transfer-ownership', { method: 'POST', body: JSON.stringify({ userId: owner.user.id }) })).status, 403);

    const moved = await ok<{ familyId: string; ownerId: string }>(owner, '/api/v1/family/transfer-ownership', {
      method: 'POST',
      body: JSON.stringify({ userId: spouse.user.id }),
    });
    assert.equal(moved.familyId, family.id);
    assert.equal(moved.ownerId, spouse.user.id);
    assert.equal((await ok<Family>(owner, '/api/v1/families/current')).id, family.id);
    assert.equal((await ok<Family>(spouse, '/api/v1/families/current')).id, family.id);
    const memberships = await ok<Membership[]>(spouse, `/api/v1/families/${family.id}/memberships`);
    assert.equal(memberships.find((item) => item.userId === spouse.user.id)?.role, 'OWNER');
    assert.equal(memberships.find((item) => item.userId === owner.user.id)?.role, 'ADMIN');
    const previousOwner = (await ok<Member[]>(spouse, '/api/v1/families/members')).find((member) => member.userId === owner.user.id);
    assert.equal(previousOwner?.accessLevel, 4);
    assert.equal((await ok<Doc[]>(spouse, '/api/v1/documents')).some((document) => document.id === record.id), false);
    assert.equal((await ok<Doc[]>(owner, '/api/v1/documents')).some((document) => document.id === record.id), true);
    const keptVault = await ok<{ id: string }>(owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'INSURANCE', assetName: 'After Handoff' }),
    });
    assert.equal(typeof keptVault.id, 'string');
    assert.equal((await call(owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) })).status, 201);
    assert.equal((await call(owner, '/api/v1/families/current', { method: 'PATCH', body: JSON.stringify({ familyName: family.familyName }) })).status, 200);
    assert.equal((await call(owner, '/api/v1/family/transfer-ownership', { method: 'POST', body: JSON.stringify({ userId: spouse.user.id }) })).status, 403);
    assert.equal((await call(owner, '/api/v1/family/dissolve', { method: 'POST', body: JSON.stringify({ confirmation: 'DISSOLVE' }) })).status, 403);
    const after = await ok<LeaveImpact & { role: string; canLeave: boolean }>(owner, '/api/v1/family/leave-impact');
    assert.equal(after.role, 'ADMIN');
    assert.equal(after.canLeave, true);
    const notices = await ok<Notice[]>(spouse, '/api/v1/notifications');
    assert.ok(notices.some((notice) => notice.message === 'Ownership transferred from Handoff Owner to Handoff Spouse'));
  });

  it('files a document quickly after ownership transfer', async () => {
    const owner = await register('Quick Vault Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Quick Vault Heir', relationship: 'SPOUSE', mobile: phone });
    const heir = await register('Quick Vault Heir', phone);
    await makeFullAccess(owner, heir.user.id);
    const family = await ok<Family>(owner, '/api/v1/families/current');
    await ok(owner, '/api/v1/family/transfer-ownership', { method: 'POST', body: JSON.stringify({ userId: heir.user.id }) });
    const noise = await prisma.family.create({ data: { familyName: 'Unrelated phones' } });
    await prisma.familyMember.createMany({
      data: Array.from({ length: 40 }, (_, index) => ({
        familyId: noise.id,
        fullName: `Unrelated ${index}`,
        relationship: 'OTHER' as const,
        mobile: `70000${String(index).padStart(5, '0')}`,
      })),
    });
    const original = familyRepository.findProfilesForClaim.bind(familyRepository);
    let scans = 0;
    familyRepository.findProfilesForClaim = async (...args) => {
      scans += 1;
      return original(...args);
    };
    try {
      const started = Date.now();
      const document = await createDocument(heir, 'After Transfer', 'LEGAL', false);
      const elapsed = Date.now() - started;
      assert.equal(scans, 0);
      assert.equal(document.uploadedById, heir.user.id);
      assert.ok(elapsed < 1000, `document create took ${elapsed}ms`);
      const visible = await ok<Doc[]>(heir, '/api/v1/documents');
      assert.equal(visible.some((item) => item.id === document.id), true);
      assert.equal((await ok<Family>(heir, '/api/v1/families/current')).id, family.id);
    } finally {
      familyRepository.findProfilesForClaim = original;
    }
  });

  it('lets an owner transfer ownership and then leave', async () => {
    const owner = await register('Transfer Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Transfer Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Transfer Spouse', phone);
    await makeFullAccess(owner, spouse.user.id);
    const family = await ok<Family>(owner, '/api/v1/families/current');
    const moved = await ok<{ ownerId: string }>(owner, '/api/v1/family/transfer-ownership', { method: 'POST', body: JSON.stringify({ userId: spouse.user.id }) });
    assert.equal(moved.ownerId, spouse.user.id);
    const memberships = await ok<Membership[]>(spouse, `/api/v1/families/${family.id}/memberships`);
    assert.equal(memberships.find((item) => item.userId === spouse.user.id)?.role, 'OWNER');
    assert.equal(memberships.find((item) => item.userId === owner.user.id)?.role, 'ADMIN');
    const audit = await ok<AuditEvent[]>(spouse, '/api/v1/family/audit');
    assert.ok(audit.some((event) => event.eventType === 'OwnershipTransferred' && event.message.includes('Transfer Owner') && event.message.includes('Transfer Spouse')));
    const left = await ok<LeaveResult>(owner, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    assert.notEqual(left.familyId, family.id);
    assert.equal((await ok<Family>(spouse, '/api/v1/families/current')).id, family.id);
    assert.equal((await ok<Family>(owner, '/api/v1/families/current')).id, left.familyId);
  });

  it('gives every member a new family and removes shares when dissolved', async () => {
    const owner = await register('Dissolve Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Dissolve Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Dissolve Spouse', phone);
    const original = await ok<Family>(owner, '/api/v1/families/current');
    const shared = await createDocument(owner, 'Dissolve Shared', 'IDENTITY', true);
    assert.equal((await call(spouse, '/api/v1/family/dissolve', { method: 'POST', body: JSON.stringify({ confirmation: 'DISSOLVE' }) })).status, 403);
    const dissolved = await ok<LeaveResult>(owner, '/api/v1/family/dissolve', { method: 'POST', body: JSON.stringify({ confirmation: 'DISSOLVE' }) });
    assert.notEqual(dissolved.familyId, original.id);
    const spouseFamily = await ok<Family>(spouse, '/api/v1/families/current');
    assert.notEqual(spouseFamily.id, original.id);
    assert.notEqual(spouseFamily.id, dissolved.familyId);
    assert.equal((await ok<Member[]>(owner, '/api/v1/families/members')).length, 1);
    assert.equal((await ok<Member[]>(spouse, '/api/v1/families/members')).length, 1);
    assert.equal((await ok<Doc[]>(spouse, '/api/v1/documents')).some((document) => document.id === shared.id), false);
    assert.equal((await ok<Doc[]>(owner, '/api/v1/documents')).some((document) => document.id === shared.id), true);
    const audit = await ok<AuditEvent[]>(owner, '/api/v1/family/audit');
    assert.ok(audit.some((event) => event.eventType === 'FamilyDissolved'));
  });

  it('hides a shared document from a member immediately after they leave', async () => {
    const owner = await register('Share Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Share Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Share Spouse', phone);
    const shared = await createDocument(owner, 'Visible Shared', 'IDENTITY', true);
    assert.equal((await ok<Doc[]>(spouse, '/api/v1/documents')).some((document) => document.id === shared.id), true);
    await ok(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    assert.equal((await ok<Doc[]>(spouse, '/api/v1/documents')).some((document) => document.id === shared.id), false);
    assert.equal((await ok<Doc[]>(owner, '/api/v1/documents')).some((document) => document.id === shared.id), true);
  });

  it('keeps ownership of a document the leaving person owns', async () => {
    const owner = await register('Owned Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Owned Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Owned Spouse', phone);
    await makeFullAccess(owner, spouse.user.id);
    const personal = await createDocument(owner, 'Still Mine', 'LEGAL', false);
    await ok(owner, '/api/v1/family/transfer-ownership', { method: 'POST', body: JSON.stringify({ userId: spouse.user.id }) });
    await ok(owner, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const kept = await ok<Doc[]>(owner, '/api/v1/documents');
    assert.equal(kept.some((document) => document.id === personal.id), true);
    assert.equal(kept.find((document) => document.id === personal.id)?.uploadedById, owner.user.id);
    assert.equal((await ok<Doc[]>(spouse, '/api/v1/documents')).some((document) => document.id === personal.id), false);
  });

  it('counts a bank account shared with one person on the leave screen', async () => {
    const owner = await register('Account Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Account Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Account Spouse', phone);
    await ok(owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({
        assetType: 'BANK_ACCOUNT',
        assetName: 'Shared bank',
        visibility: 'SHARED',
        sharedWithUserIds: [spouse.user.id],
      }),
    });
    const impact = await ok<LeaveImpact & { sharedAccountCount: number; sharedDocumentCount: number }>(spouse, '/api/v1/family/leave-impact');
    assert.equal(impact.sharedDocumentCount, 0);
    assert.equal(impact.sharedAccountCount, 1);
    const ownerImpact = await ok<LeaveImpact & { sharedAccountCount: number }>(owner, '/api/v1/family/leave-impact');
    assert.equal(ownerImpact.sharedAccountCount, 0);
  });

  it('recalculates family member totals after a member leaves', async () => {
    const owner = await register('Count Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Count Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Count Spouse', phone);
    const before = await ok<Member[]>(owner, '/api/v1/families/members');
    const impact = await ok<LeaveImpact>(spouse, '/api/v1/family/leave-impact');
    assert.equal(impact.memberCount, before.length);
    assert.equal(impact.sharedMemberCount, before.length - 1);
    await ok(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    assert.equal((await ok<Member[]>(owner, '/api/v1/families/members')).length, before.length - 1);
    assert.equal((await ok<Member[]>(spouse, '/api/v1/families/members')).length, 1);
  });

  it('stops a sole guardian from leaving until another guardian is assigned', async () => {
    const owner = await register('Guard Owner');
    const phone = nextPhone();
    const profile = await addMember(owner, { fullName: 'Guard Spouse', relationship: 'SPOUSE', mobile: phone, isGuardian: true });
    const spouse = await register('Guard Spouse', phone);
    await addMember(owner, { fullName: 'Guard Child', relationship: 'CHILD' });
    const blocked = await call(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    assert.equal(blocked.status, 400);
    assert.match(detail(blocked.body), /guardian/i);
    const members = await ok<Member[]>(owner, '/api/v1/families/members');
    const self = members.find((member) => member.userId === owner.user.id);
    assert.ok(self);
    await ok(owner, `/api/v1/families/members/${self.id}`, { method: 'PATCH', body: JSON.stringify({ isGuardian: true }) });
    assert.equal(profile.isGuardian, true);
    assert.equal((await call(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) })).status, 200);
  });

  it('keeps personal accounts and documents visible after leaving and rejoining', async () => {
    const owner = await register('Keep Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Keep Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Keep Spouse', phone);
    const account = await ok<{ id: string }>(spouse, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'SBI' }),
    });
    const policy = await ok<{ id: string }>(spouse, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'INSURANCE', assetName: 'Term' }),
    });
    const document = await ok<{ id: string; storageUrl: string }>(spouse, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Passport', documentType: 'IDENTITY', isSharedWithFamily: false, storageUrl: 'https://files.example/passport' }),
    });
    const shared = await ok<Family>(owner, '/api/v1/families/current');
    await ok(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    assert.equal((await ok<{ id: string; visibility: string }[]>(spouse, '/api/v1/financial-assets')).find((row) => row.id === account.id)?.visibility, 'PRIVATE');
    const laterAccount = await ok<{ id: string; familyId: string }>(spouse, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'After leaving' }),
    });
    const laterDocument = await ok<{ id: string; familyId: string; storageUrl: string }>(spouse, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'After leaving', documentType: 'IDENTITY', isSharedWithFamily: false, storageUrl: 'https://files.example/after' }),
    });
    assert.notEqual(laterAccount.familyId, shared.id);
    assert.equal(laterDocument.familyId, laterAccount.familyId);
    const invite = await ok<{ joinUrl: string }>(owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) });
    const token = invite.joinUrl.split('/').pop() ?? '';
    await ok(spouse, '/api/v1/families/invitations/accept', { method: 'POST', body: JSON.stringify({ token, choice: 'new' }) });
    const back = await ok<{ id: string; familyId: string; visibility: string; createdByUserId: string }[]>(spouse, '/api/v1/financial-assets');
    const kept = back.find((row) => row.id === account.id);
    assert.ok(kept);
    assert.equal(kept.familyId, shared.id);
    assert.equal(kept.visibility, 'PRIVATE');
    assert.equal(kept.createdByUserId, spouse.user.id);
    assert.equal(back.filter((row) => row.id === account.id).length, 1);
    assert.equal(back.some((row) => row.id === policy.id), true);
    const stayed = back.find((row) => row.id === laterAccount.id);
    assert.ok(stayed);
    assert.equal(stayed.familyId, laterAccount.familyId);
    assert.equal(stayed.createdByUserId, spouse.user.id);
    assert.equal(back.filter((row) => row.id === laterAccount.id).length, 1);
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/financial-assets')).some((row) => row.id === account.id || row.id === laterAccount.id), false);
    const docs = await ok<{ id: string; familyId: string; createdByUserId: string; storageUrl: string }[]>(spouse, '/api/v1/documents');
    const keptDocument = docs.find((row) => row.id === document.id);
    assert.equal(keptDocument?.createdByUserId, spouse.user.id);
    assert.equal(keptDocument?.familyId, shared.id);
    assert.equal(keptDocument?.storageUrl, 'https://files.example/passport');
    const stayedDocument = docs.find((row) => row.id === laterDocument.id);
    assert.equal(stayedDocument?.familyId, laterDocument.familyId);
    assert.equal(stayedDocument?.storageUrl, laterDocument.storageUrl);
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/documents')).some((row) => row.id === document.id || row.id === laterDocument.id), false);
    assert.equal((await call(spouse, `/api/v1/financial-assets/${laterAccount.id}`)).status, 200);
    await ok(spouse, `/api/v1/financial-assets/${account.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'SHARED', sharedWithUserIds: [owner.user.id] }),
    });
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/financial-assets')).some((row) => row.id === account.id), true);
    await ok(spouse, `/api/v1/financial-assets/${account.id}`, { method: 'PATCH', body: JSON.stringify({ visibility: 'PRIVATE' }) });
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/financial-assets')).some((row) => row.id === account.id), false);
  });

  it('keeps private and shared accounts visible immediately after leaving', async () => {
    const owner = await register('Away Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Away Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Away Spouse', phone);
    await ok(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const firstInvite = await ok<{ joinUrl: string }>(owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) });
    await ok(spouse, '/api/v1/families/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token: firstInvite.joinUrl.split('/').pop(), choice: 'new' }),
    });
    const shared = await ok<Family>(owner, '/api/v1/families/current');
    const privateAccount = await ok<{ id: string }>(spouse, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Private Kotak', visibility: 'PRIVATE' }),
    });
    const sharedAccount = await ok<{ id: string }>(spouse, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Shared Kotak', visibility: 'SHARED', sharedWithUserIds: [owner.user.id] }),
    });
    const statement = await ok<{ id: string; storageUrl: string }>(spouse, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Kotak statement', documentType: 'BANKING', assetId: privateAccount.id, isSharedWithFamily: false, storageUrl: 'https://files.example/kotak-statement' }),
    });
    const before = await ok<{ id: string }[]>(spouse, '/api/v1/financial-assets');
    assert.equal(before.some((row) => row.id === privateAccount.id), true);
    assert.equal(before.some((row) => row.id === sharedAccount.id), true);
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/financial-assets')).some((row) => row.id === sharedAccount.id), true);
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/financial-assets')).some((row) => row.id === privateAccount.id), false);

    await ok(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const away = await ok<{ id: string; visibility: string; createdByUserId: string }[]>(spouse, '/api/v1/financial-assets');
    for (const id of [privateAccount.id, sharedAccount.id]) {
      const row = away.find((item) => item.id === id);
      assert.ok(row);
      assert.equal(row.visibility, 'PRIVATE');
      assert.equal(row.createdByUserId, spouse.user.id);
      assert.equal(away.filter((item) => item.id === id).length, 1);
    }
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/financial-assets')).some((row) => row.id === privateAccount.id || row.id === sharedAccount.id), false);
    const personal = await ok<Family>(spouse, '/api/v1/families/current');
    assert.notEqual(personal.id, shared.id);
    const edited = await ok<{ assetName: string }>(spouse, `/api/v1/financial-assets/${privateAccount.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ assetName: 'Private Kotak updated' }),
    });
    assert.equal(edited.assetName, 'Private Kotak updated');
    const opened = await ok<{ storageUrl: string; assetId: string | null }>(spouse, `/api/v1/documents/${statement.id}`);
    assert.equal(opened.storageUrl, statement.storageUrl);
    assert.equal(opened.assetId, privateAccount.id);
    const download = await fetch(`${base}/api/v1/documents/${statement.id}/download`, {
      headers: { authorization: `Bearer ${spouse.accessToken}` },
      redirect: 'manual',
    });
    assert.equal(download.status, 302);
    assert.equal(download.headers.get('location'), statement.storageUrl);
    const later = await ok<{ id: string; familyId: string }>(spouse, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'INSURANCE', assetName: 'After leaving', visibility: 'PRIVATE' }),
    });

    const returnInvite = await ok<{ joinUrl: string }>(owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) });
    await ok(spouse, '/api/v1/families/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token: returnInvite.joinUrl.split('/').pop(), choice: 'restore' }),
    });
    const back = await ok<{ id: string; visibility: string; familyId: string }[]>(spouse, '/api/v1/financial-assets');
    assert.equal(back.find((row) => row.id === privateAccount.id)?.visibility, 'PRIVATE');
    assert.equal(back.find((row) => row.id === sharedAccount.id)?.visibility, 'PRIVATE');
    assert.equal(back.find((row) => row.id === later.id)?.familyId, later.familyId);
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/financial-assets')).some((row) => row.id === privateAccount.id || row.id === sharedAccount.id || row.id === later.id), false);
  });

  it('keeps a full access member\'s accounts visible after leaving', async () => {
    const owner = await register('Full Away Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Full Away Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Full Away Spouse', phone);
    await makeFullAccess(owner, spouse.user.id);
    const account = await ok<{ id: string }>(spouse, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Full access account', visibility: 'PRIVATE' }),
    });
    await ok(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const away = await ok<{ id: string; visibility: string; createdByUserId: string }[]>(spouse, '/api/v1/financial-assets');
    const kept = away.find((row) => row.id === account.id);
    assert.equal(kept?.visibility, 'PRIVATE');
    assert.equal(kept?.createdByUserId, spouse.user.id);
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/financial-assets')).some((row) => row.id === account.id), false);
  });

  it('keeps personal accounts visible when rejoining after 30 days', async () => {
    const owner = await register('Late Away Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Late Away Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Late Away Spouse', phone);
    const family = await ok<Family>(owner, '/api/v1/families/current');
    const account = await ok<{ id: string }>(spouse, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Late account', visibility: 'SHARED', sharedWithUserIds: [owner.user.id] }),
    });
    await ok(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    assert.equal((await ok<{ id: string; visibility: string }[]>(spouse, '/api/v1/financial-assets')).find((row) => row.id === account.id)?.visibility, 'PRIVATE');
    await prisma.$executeRaw`
      UPDATE membership_restorations
      SET restore_until = NOW() - interval '1 minute'
      WHERE family_id = ${family.id}::uuid AND user_id = ${spouse.user.id}::uuid
    `;
    const invite = await ok<{ joinUrl: string }>(owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) });
    await ok(spouse, '/api/v1/families/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token: invite.joinUrl.split('/').pop() }),
    });
    const back = await ok<{ id: string; visibility: string }[]>(spouse, '/api/v1/financial-assets');
    assert.equal(back.find((row) => row.id === account.id)?.visibility, 'PRIVATE');
    assert.equal((await ok<{ id: string }[]>(owner, '/api/v1/financial-assets')).some((row) => row.id === account.id), false);
  });

  it('reuses one personal household when leaving and rejoining repeatedly', async () => {
    const owner = await register('Cycle Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Cycle Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Cycle Spouse', phone);
    const shared = await ok<Family>(owner, '/api/v1/families/current');
    assert.equal((await ok<Family>(spouse, '/api/v1/families/current')).id, shared.id);
    assert.equal((await ok<Family[]>(spouse, '/api/v1/families')).length, 1);

    const account = await ok<VaultAccount>(spouse, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Cycle Kotak', visibility: 'SHARED', sharedWithUserIds: [owner.user.id] }),
    });
    const statement = await ok<{ id: string; storageUrl: string; assetId: string | null }>(spouse, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Cycle statement', documentType: 'BANKING', assetId: account.id, visibility: 'SHARED', sharedWithUserIds: [owner.user.id], storageUrl: 'https://files.example/cycle-statement' }),
    });
    assert.equal((await ok<VaultAccount[]>(owner, '/api/v1/financial-assets')).some((row) => row.id === account.id), true);

    const firstLeave = await ok<LeaveResult>(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const personalId = firstLeave.familyId;
    assert.notEqual(personalId, shared.id);
    assert.deepEqual(await ownedHouseholdIds(spouse.user.id), [personalId]);
    assert.equal((await ok<Family>(spouse, '/api/v1/families/current')).id, personalId);
    await assertPersonalRecord(spouse, owner, account.id, statement, personalId, shared.id);

    for (let cycle = 0; cycle < 3; cycle += 1) {
      const invite = await ok<{ joinUrl: string }>(owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) });
      await ok(spouse, '/api/v1/families/invitations/accept', {
        method: 'POST',
        body: JSON.stringify({ token: invite.joinUrl.split('/').pop(), choice: 'restore' }),
      });
      assert.equal((await ok<Family>(spouse, '/api/v1/families/current')).id, shared.id);
      const homes = await ok<Family[]>(spouse, '/api/v1/families');
      assert.equal(homes.length, 2);
      assert.equal(homes.some((family) => family.id === personalId), true);
      assert.deepEqual(await ownedHouseholdIds(spouse.user.id), [personalId]);
      const rejoined = await ok<VaultAccount[]>(spouse, '/api/v1/financial-assets');
      assert.equal(rejoined.filter((row) => row.id === account.id).length, 1);
      assert.equal(rejoined.find((row) => row.id === account.id)?.visibility, 'PRIVATE');
      assert.equal(rejoined.find((row) => row.id === account.id)?.createdByUserId, spouse.user.id);
      assert.equal(rejoined.find((row) => row.id === account.id)?.sharedWith.length, 0);
      assert.equal((await ok<VaultAccount[]>(owner, '/api/v1/financial-assets')).some((row) => row.id === account.id), false);

      const left = await ok<LeaveResult>(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
      assert.equal(left.familyId, personalId);
      assert.deepEqual(await ownedHouseholdIds(spouse.user.id), [personalId]);
      assert.equal((await ok<Family[]>(spouse, '/api/v1/families')).length, 1);
      await assertPersonalRecord(spouse, owner, account.id, statement, personalId, shared.id);
    }

    const storedAccounts = await prisma.financialAsset.count({ where: { createdByUserId: spouse.user.id, assetName: 'Cycle Kotak' } });
    assert.equal(storedAccounts, 1);
  });

  it('explains leaving and restores family relationships within 30 days', async () => {
    const owner = await register('Restore Owner');
    const phone = nextPhone();
    const added = await addMember(owner, { fullName: 'Restore Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Restore Spouse', phone);
    await prisma.familyMember.update({ where: { id: added.id }, data: { accessLevel: 4, isExecutor: true } });
    const shared = await ok<{ id: string }>(owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({
        assetType: 'BANK_ACCOUNT',
        assetName: 'Shared bank',
        visibility: 'SHARED',
        sharedWithUserIds: [spouse.user.id],
      }),
    });
    const personal = await createDocument(spouse, 'Restore Personal', 'LEGAL', false);
    const before = await ok<LeaveImpact & { restoreUntil: string; sharedAccountCount: number; canLeave: boolean }>(spouse, '/api/v1/family/leave-impact');
    assert.equal(before.canLeave, true);
    assert.equal(before.sharedAccountCount, 1);
    const until = new Date(before.restoreUntil).getTime();
    assert.ok(until > Date.now() + 29 * 24 * 60 * 60 * 1000);
    assert.equal((await ok<{ id: string }[]>(spouse, '/api/v1/financial-assets')).some((asset) => asset.id === shared.id), true);

    const family = await ok<Family>(owner, '/api/v1/families/current');
    await ok(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    assert.equal((await ok<{ id: string }[]>(spouse, '/api/v1/financial-assets')).some((asset) => asset.id === shared.id), false);
    const kept = await prisma.document.findUnique({ where: { id: personal.id } });
    assert.equal(kept?.createdByUserId, spouse.user.id);
    assert.notEqual(kept?.familyId, family.id);

    const invite = await ok<{ joinUrl: string }>(owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({ role: 'MEMBER' }) });
    const token = invite.joinUrl.split('/').pop() ?? '';
    const pending = await ok<{ joined: boolean; restoration: { relationship: string } | null }>(spouse, '/api/v1/families/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    assert.equal(pending.joined, false);
    assert.equal(pending.restoration?.relationship, 'SPOUSE');
    const restored = await ok<{ joined: boolean; role: string }>(spouse, '/api/v1/families/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token, choice: 'restore' }),
    });
    assert.equal(restored.joined, true);
    assert.equal(restored.role, 'MEMBER');
    const members = await ok<Member[]>(owner, '/api/v1/families/members');
    const profile = members.find((member) => member.userId === spouse.user.id);
    assert.equal(profile?.relationship, 'SPOUSE');
    assert.equal(profile?.accessLevel, 4);
    assert.equal(profile?.isExecutor, false);
    assert.equal((await ok<{ id: string }[]>(spouse, '/api/v1/financial-assets')).some((asset) => asset.id === shared.id), false);
    assert.equal((await prisma.document.findUnique({ where: { id: personal.id } }))?.createdByUserId, spouse.user.id);
  });

  it('joins as a new member after the 30 day restore window', async () => {
    const owner = await register('Expired Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Expired Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Expired Spouse', phone);
    const family = await ok<Family>(owner, '/api/v1/families/current');
    await ok(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    await prisma.$executeRaw`
      UPDATE membership_restorations
      SET restore_until = NOW() - interval '1 minute'
      WHERE family_id = ${family.id}::uuid AND user_id = ${spouse.user.id}::uuid
    `;
    const invite = await ok<{ joinUrl: string }>(owner, '/api/v1/families/invitations', { method: 'POST', body: JSON.stringify({}) });
    const token = invite.joinUrl.split('/').pop() ?? '';
    const joined = await ok<{ joined: boolean; restoration: unknown }>(spouse, '/api/v1/families/invitations/accept', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    assert.equal(joined.joined, true);
    assert.equal(joined.restoration, null);
    const members = await ok<Member[]>(owner, '/api/v1/families/members');
    const profile = members.find((member) => member.userId === spouse.user.id);
    assert.equal(profile?.relationship, 'OTHER');
  });

  it('notifies the remaining family and the person who left', async () => {
    const owner = await register('Notice Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Notice Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Notice Spouse', phone);
    await ok(spouse, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const remaining = await ok<Notice[]>(owner, '/api/v1/notifications');
    const departed = await ok<Notice[]>(spouse, '/api/v1/notifications');
    assert.ok(remaining.some((notice) => notice.message === 'Notice Spouse left the family.'));
    assert.ok(departed.some((notice) => notice.message === 'You have successfully created your own family.'));
  });

  it('records leave, transfer, and dissolve in the audit trail', async () => {
    const owner = await register('Audit Owner');
    const phone = nextPhone();
    await addMember(owner, { fullName: 'Audit Spouse', relationship: 'SPOUSE', mobile: phone });
    const spouse = await register('Audit Spouse', phone);
    await makeFullAccess(owner, spouse.user.id);
    await ok(owner, '/api/v1/family/transfer-ownership', { method: 'POST', body: JSON.stringify({ userId: spouse.user.id }) });
    await ok(owner, '/api/v1/family/leave', { method: 'POST', body: JSON.stringify({ confirmation: 'LEAVE' }) });
    const origin = await ok<AuditEvent[]>(spouse, '/api/v1/family/audit');
    assert.ok(origin.some((event) => event.eventType === 'OwnershipTransferred' && event.message === 'Ownership transferred from Audit Owner to Audit Spouse'));
    assert.ok(origin.some((event) => event.eventType === 'FamilyLeaveInitiated'));
    assert.ok(origin.some((event) => event.eventType === 'FamilyLeaveCompleted' && event.message === 'Audit Owner left Audit Owner\'s family'));
    const personal = await ok<AuditEvent[]>(owner, '/api/v1/family/audit');
    assert.ok(personal.some((event) => event.eventType === 'FamilyLeaveCompleted'));

    const dissolver = await register('Audit Dissolve');
    const dissolvePhone = nextPhone();
    await addMember(dissolver, { fullName: 'Audit Dissolve Spouse', relationship: 'SPOUSE', mobile: dissolvePhone });
    await register('Audit Dissolve Spouse', dissolvePhone);
    await ok(dissolver, '/api/v1/family/dissolve', { method: 'POST', body: JSON.stringify({ confirmation: 'DISSOLVE' }) });
    const dissolved = await ok<AuditEvent[]>(dissolver, '/api/v1/family/audit');
    assert.ok(dissolved.some((event) => event.eventType === 'FamilyDissolved' && event.message === 'Family dissolved'));
  });
});

describe('offline visibility sync', () => {
  it('drops revoked documents and keeps documents that are still shared', () => {
    const cached = [{ id: 'shared' }, { id: 'revoked' }];
    const visible = [{ id: 'shared' }, { id: 'fresh' }];
    assert.deepEqual(syncVisibleCache(cached, visible).map((item) => item.id), ['shared', 'fresh']);
  });
});

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }),
  });
}

async function login(mobile: string): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ mobile, password }),
  });
}

function token(auth: Auth): Auth {
  return auth;
}

async function makeFullAccess(auth: Auth, userId: string): Promise<void> {
  const members = await ok<Member[]>(auth, '/api/v1/families/members');
  const profile = members.find((member) => member.userId === userId);
  assert.ok(profile);
  await ok(auth, `/api/v1/families/members/${profile.id}`, { method: 'PATCH', body: JSON.stringify({ accessLevel: 4 }) });
}

async function addMember(auth: Auth, input: { fullName: string; relationship: string; mobile?: string; isGuardian?: boolean }): Promise<Member> {
  return ok<Member>(auth, '/api/v1/families/members', { method: 'POST', body: JSON.stringify(input) });
}

async function uploadFamilyPhoto(auth: Auth): Promise<{ status: number; body: unknown }> {
  const body = new FormData();
  body.append('file', new Blob([Uint8Array.from([0xff, 0xd8, 0xff, 0xd9])], { type: 'image/jpeg' }), 'family.jpg');
  return call(auth, '/api/v1/families/current/card-photo', { method: 'POST', body });
}

async function ownedHouseholdIds(userId: string): Promise<string[]> {
  const rows = await prisma.familyMembership.findMany({
    where: { userId, role: 'OWNER' },
    select: { familyId: true },
    orderBy: { familyId: 'asc' },
  });
  return rows.map((row) => row.familyId);
}

async function assertPersonalRecord(spouse: Auth, owner: Auth, accountId: string, statement: StoredPaper, personalId: string, sharedId: string): Promise<void> {
  const accounts = await ok<VaultAccount[]>(spouse, '/api/v1/financial-assets');
  const account = accounts.find((row) => row.id === accountId);
  assert.equal(accounts.filter((row) => row.id === accountId).length, 1);
  assert.equal(account?.visibility, 'PRIVATE');
  assert.equal(account?.createdByUserId, spouse.user.id);
  assert.equal(account?.familyId, personalId);
  assert.equal(account?.sharedWith.length, 0);
  const opened = await ok<StoredPaper>(spouse, `/api/v1/documents/${statement.id}`);
  const storedAccount = await prisma.financialAsset.findUnique({ where: { id: accountId } });
  const storedDocument = await prisma.document.findUnique({ where: { id: statement.id } });
  assert.equal(opened.storageUrl, statement.storageUrl);
  assert.equal(opened.assetId, accountId);
  assert.equal(storedAccount?.createdByUserId, spouse.user.id);
  assert.equal(storedAccount?.visibility, 'PRIVATE');
  assert.equal(storedAccount?.familyId, personalId);
  assert.equal(storedAccount?.originFamilyId, sharedId);
  assert.equal(storedDocument?.createdByUserId, spouse.user.id);
  assert.equal(storedDocument?.storageUrl, statement.storageUrl);
  assert.equal(storedDocument?.assetId, accountId);
  assert.equal(storedDocument?.originFamilyId, sharedId);
  assert.equal((await ok<VaultAccount[]>(owner, '/api/v1/financial-assets')).some((row) => row.id === accountId), false);
}

async function createDocument(auth: Auth, fileName: string, documentType: string, isSharedWithFamily: boolean): Promise<Doc> {
  return ok<Doc>(auth, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName, documentType, isSharedWithFamily, storageUrl: `https://files.example/${fileName}` }),
  });
}

async function share(auth: Auth, id: string, isSharedWithFamily: boolean): Promise<void> {
  await ok(auth, `/api/v1/documents/${id}`, { method: 'PATCH', body: JSON.stringify({ isSharedWithFamily }) });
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

function detail(body: unknown): string {
  if (body && typeof body === 'object' && 'detail' in body) return String((body as { detail: unknown }).detail);
  return '';
}

function nextPhone(): string {
  phones += 1;
  return `8${String(Date.now()).slice(-8)}${phones % 10}`;
}
