import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { archiveCutoff, purgeExpiredArchives } from './modules/archive/archive-purge.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string } };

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

describe('archive purge retention', () => {
  it('keeps records before expiry, purges at and after expiry, and skips restored rows', async () => {
    const owner = await register('Purge Owner');
    const kept = await createDocument(owner, 'Keep archived');
    const restored = await createDocument(owner, 'Restore me');
    const expired = await createDocument(owner, 'Expire me');
    const account = await ok<{ id: string }>(owner, '/api/v1/financial-assets', {
      method: 'POST',
      body: JSON.stringify({ assetType: 'BANK_ACCOUNT', assetName: 'Purge account', visibility: 'PRIVATE' }),
    });
    const attached = await ok<{ id: string }>(owner, '/api/v1/documents', {
      method: 'POST',
      body: JSON.stringify({ fileName: 'Account file', documentType: 'BANKING', visibility: 'PRIVATE', assetId: account.id, storageUrl: 'https://files.example/account.pdf' }),
    });
    const contact = await ok<{ id: string }>(owner, '/api/v1/emergency-contacts', {
      method: 'POST',
      body: JSON.stringify({ contactName: 'Purge Contact', phone: '6000000000' }),
    });
    const note = await ok<{ id: string }>(owner, '/api/v1/confidential-instructions', {
      method: 'POST',
      body: JSON.stringify({ instructionTitle: 'Purge note', instructionText: 'Keep this private', instructionCategory: 'OTHER', releaseTrigger: 'MANUAL' }),
    });
    const archivedMember = await ok<{ id: string }>(owner, '/api/v1/families/members', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Archived Profile', relationship: 'OTHER' }),
    });

    await ok(owner, `/api/v1/documents/${kept.id}`, { method: 'DELETE' });
    await ok(owner, `/api/v1/documents/${restored.id}`, { method: 'DELETE' });
    await ok(owner, `/api/v1/documents/${expired.id}`, { method: 'DELETE' });
    await ok(owner, `/api/v1/financial-assets/${account.id}`, { method: 'DELETE' });
    await ok(owner, `/api/v1/emergency-contacts/${contact.id}`, { method: 'DELETE' });
    await ok(owner, `/api/v1/confidential-instructions/${note.id}`, { method: 'DELETE' });
    await ok(owner, `/api/v1/families/members/${archivedMember.id}`, { method: 'DELETE' });
    await ok(owner, `/api/v1/documents/${restored.id}/restore`, { method: 'POST' });

    const now = new Date();
    await prisma.document.update({ where: { id: kept.id }, data: { archivedAt: new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000) } });
    await prisma.document.update({ where: { id: expired.id }, data: { archivedAt: archiveCutoff(now) } });
    await prisma.financialAsset.update({ where: { id: account.id }, data: { archivedAt: new Date(now.getTime() - 16 * 24 * 60 * 60 * 1000) } });
    await prisma.emergencyContact.update({ where: { id: contact.id }, data: { archivedAt: new Date(now.getTime() - 16 * 24 * 60 * 60 * 1000) } });
    await prisma.confidentialInstruction.update({ where: { id: note.id }, data: { archivedAt: new Date(now.getTime() - 16 * 24 * 60 * 60 * 1000) } });
    await prisma.familyMember.update({ where: { id: archivedMember.id }, data: { archivedAt: new Date(now.getTime() - 16 * 24 * 60 * 60 * 1000) } });

    await purgeExpiredArchives(now);

    assert.ok(await prisma.document.findUnique({ where: { id: kept.id } }));
    assert.ok(await prisma.document.findUnique({ where: { id: restored.id } }));
    assert.equal(await prisma.document.findUnique({ where: { id: expired.id } }), null);
    assert.equal(await prisma.financialAsset.findUnique({ where: { id: account.id } }), null);
    assert.equal(await prisma.document.findUnique({ where: { id: attached.id } }), null);
    assert.equal(await prisma.emergencyContact.findUnique({ where: { id: contact.id } }), null);
    assert.equal(await prisma.confidentialInstruction.findUnique({ where: { id: note.id } }), null);
    assert.equal(await prisma.familyMember.findUnique({ where: { id: archivedMember.id } }), null);
  });

  it('rejects unauthorized purge attempts', async () => {
    const owner = await register('Purge Guard Owner');
    const phone = nextPhone();
    await ok(owner, '/api/v1/families/members', { method: 'POST', body: JSON.stringify({ fullName: 'Purge Member', relationship: 'SIBLING', mobile: phone }) });
    const member = await register('Purge Member', phone);
    const document = await createDocument(owner, 'Owner archive');
    await ok(owner, `/api/v1/documents/${document.id}`, { method: 'DELETE' });
    assert.equal((await call(member, `/api/v1/documents/${document.id}/purge`, { method: 'POST' })).status, 403);
    assert.equal((await call(null, `/api/v1/documents/${document.id}/purge`, { method: 'POST' })).status, 401);
  });
});

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', { method: 'POST', body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }) });
}

async function createDocument(auth: Auth, fileName: string): Promise<{ id: string }> {
  return ok(auth, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName, documentType: 'OTHER', isSharedWithFamily: false, storageUrl: `https://files.example/${fileName}` }),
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
