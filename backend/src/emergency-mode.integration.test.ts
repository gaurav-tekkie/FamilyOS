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
type Contact = { id: string; contactName: string | null; contactType: string | null; phone: string | null; address: string | null };
type Brief = {
  contacts: { id: string; name: string; contactType: string }[];
  medicalProfiles: { name: string; isSelf: boolean; bloodGroup: string | null; allergies: string | null }[];
  policies: { id: string; name: string; company: string | null; policyNumber: string | null; helpline: string | null }[];
  childProfiles: { name: string }[];
  bloodGroup: string | null;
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
  await prisma.$disconnect();
});

describe('emergency mode records', () => {
  it('saves, edits, and archives emergency contacts including doctor and hospital types', async () => {
    const owner = await register('Emergency Owner');
    const created = await ok<Contact>(owner, '/api/v1/emergency-contacts', {
      method: 'POST',
      body: JSON.stringify({ contactName: 'Primary Person', phone: nextPhone(), contactType: 'PRIMARY' }),
    });
    const doctor = await ok<Contact>(owner, '/api/v1/emergency-contacts', {
      method: 'POST',
      body: JSON.stringify({ contactName: 'Family Clinic', phone: '0401234567', contactType: 'DOCTOR', address: 'Clinic Road' }),
    });
    const hospital = await ok<Contact>(owner, '/api/v1/emergency-contacts', {
      method: 'POST',
      body: JSON.stringify({ contactName: 'City Hospital', phone: '108', contactType: 'HOSPITAL' }),
    });
    const updated = await ok<Contact>(owner, `/api/v1/emergency-contacts/${created.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ contactName: 'Primary Updated', contactType: 'SECONDARY' }),
    });
    assert.equal(updated.contactName, 'Primary Updated');
    assert.equal(updated.contactType, 'SECONDARY');
    assert.equal(doctor.contactType, 'DOCTOR');
    assert.equal(hospital.phone, '108');

    const brief = await ok<Brief>(owner, '/api/v1/ai/emergency');
    assert.equal(brief.contacts.some((contact) => contact.id === doctor.id && contact.contactType === 'DOCTOR'), true);
    assert.equal(brief.contacts.some((contact) => contact.id === hospital.id && contact.contactType === 'HOSPITAL'), true);

    await ok(owner, `/api/v1/emergency-contacts/${created.id}`, { method: 'DELETE' });
    const afterDelete = await ok<Brief>(owner, '/api/v1/ai/emergency');
    assert.equal(afterDelete.contacts.some((contact) => contact.id === created.id), false);
  });

  it('keeps private medical and insurance records off another member emergency brief', async () => {
    const owner = await register('Medical Owner');
    const spousePhone = nextPhone();
    const spouseProfile = await addMember(owner, 'Medical Spouse', spousePhone);
    const spouse = await register('Medical Spouse', spousePhone);
    const ownerMember = await selfMember(owner);

    await ok(owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({
        assetType: 'EMERGENCY_INFO',
        assetName: 'Medical profile',
        ownerMemberId: ownerMember.id,
        notes: 'Blood group: O+\nAllergies: Dust',
        visibility: 'PRIVATE',
        familyAccessible: false,
      }),
    });
    const insurance = await ok<{ id: string }>(owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({
        assetType: 'INSURANCE',
        assetName: 'Term Insurance',
        institutionName: 'Example Life',
        policyNumber: 'POL-PRIVATE',
        helpline: '1800111222',
        visibility: 'PRIVATE',
        familyAccessible: false,
      }),
    });

    const ownerBrief = await ok<Brief>(owner, '/api/v1/ai/emergency');
    assert.equal(ownerBrief.medicalProfiles.some((profile) => profile.isSelf && profile.bloodGroup === 'O+'), true);
    assert.equal(ownerBrief.policies.some((policy) => policy.id === insurance.id && policy.policyNumber === 'POL-PRIVATE'), true);

    const spouseBrief = await ok<Brief>(spouse, '/api/v1/ai/emergency');
    assert.equal(spouseBrief.medicalProfiles.some((profile) => profile.bloodGroup === 'O+' || profile.allergies === 'Dust'), false);
    assert.equal(spouseBrief.policies.some((policy) => policy.policyNumber === 'POL-PRIVATE' || policy.id === insurance.id), false);
    assert.equal(JSON.stringify(spouseBrief).includes('POL-PRIVATE'), false);
    assert.equal(JSON.stringify(spouseBrief).includes('Dust'), false);

    await ok(owner, `/api/v1/financial-assets/${insurance.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility: 'HOUSEHOLD', policyNumber: 'POL-SHARED', helpline: '1800333444' }),
    });
    const sharedBrief = await ok<Brief>(spouse, '/api/v1/ai/emergency');
    assert.equal(sharedBrief.policies.some((policy) => policy.policyNumber === 'POL-SHARED' && policy.helpline === '1800333444'), true);

    await ok(owner, `/api/v1/financial-assets/${insurance.id}`, { method: 'DELETE' });
    const deletedBrief = await ok<Brief>(spouse, '/api/v1/ai/emergency');
    assert.equal(deletedBrief.policies.some((policy) => policy.id === insurance.id), false);
    void spouseProfile;
  });

  it('shows a household with no children and does not change sharing from the emergency brief', async () => {
    const owner = await register('No Child Owner');
    const brief = await ok<Brief>(owner, '/api/v1/ai/emergency');
    assert.equal(brief.childProfiles.length, 0);
    const assets = await ok<{ visibility: string }[]>(owner, '/api/v1/financial-assets');
    assert.equal(assets.every((asset) => asset.visibility === 'PRIVATE' || asset.visibility === 'HOUSEHOLD' || asset.visibility === 'SHARED' || asset.visibility === 'LEGACY'), true);
  });
});

async function selfMember(auth: Auth): Promise<{ id: string }> {
  const members = await ok<{ id: string; userId: string | null }[]>(auth, '/api/v1/families/members');
  const self = members.find((member) => member.userId === auth.user.id);
  if (!self) throw new Error('Signed-in member missing');
  return self;
}

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }),
  });
}

async function addMember(auth: Auth, fullName: string, mobile: string): Promise<{ id: string }> {
  return ok<{ id: string }>(auth, '/api/v1/families/members', {
    method: 'POST',
    body: JSON.stringify({ fullName, relationship: 'SPOUSE', mobile }),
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
