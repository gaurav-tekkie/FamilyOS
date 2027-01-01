import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { AppError } from './utils/app-error.js';
import { setObjectStoreForTests, type ObjectStore } from './modules/documents/object-storage.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string } };
type Doc = { id: string; familyId: string; storageUrl: string };

function memoryStore(options: { failPut?: boolean; failRead?: boolean } = {}): ObjectStore & { objects: Map<string, Buffer> } {
  const objects = new Map<string, Buffer>();
  return {
    objects,
    async put(key, bytes) {
      if (options.failPut) throw new AppError(503, 'Service Unavailable', 'Document storage is unavailable');
      objects.set(key, Buffer.from(bytes));
    },
    async get(key) {
      if (options.failRead) throw new AppError(503, 'Service Unavailable', 'Document storage is unavailable');
      const bytes = objects.get(key);
      if (!bytes) throw new AppError(404, 'Not Found', 'Document file has not been uploaded');
      return bytes;
    },
    async exists(key) {
      if (options.failRead) throw new AppError(503, 'Service Unavailable', 'Document storage is unavailable');
      return objects.has(key);
    },
    async delete(key) {
      objects.delete(key);
    },
  };
}

before(async () => {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl?.endsWith('/familyos_test')) throw new Error('Refusing to test against a non-test database');
  applyTestMigrations();
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  setObjectStoreForTests(null);
  delete process.env.STORAGE_PROVIDER;
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  await prisma.$disconnect();
});

describe('vault storage safety', () => {
  it('rejects an invalid file type and an oversized file', async () => {
    const owner = await register('Type Owner');
    const document = await createDocument(owner, 'Policy');
    const invalid = await upload(owner, document.id, 'payload.exe', 'application/octet-stream', [1, 2, 3]);
    assert.equal(invalid.status, 400);
    const oversized = await upload(owner, document.id, 'huge.pdf', 'application/pdf', Buffer.alloc(15 * 1024 * 1024 + 1));
    assert.equal(oversized.status, 400);
  });

  it('keeps private downloads closed to other household members', async () => {
    const owner = await register('Private Owner');
    const memberPhone = nextPhone();
    await addMember(owner, 'Private Member', memberPhone);
    const member = await register('Private Member', memberPhone);
    const document = await createDocument(owner, 'Private paper');
    assert.equal((await upload(owner, document.id, 'private.pdf', 'application/pdf', [9, 8, 7])).status, 200);
    const ownerDownload = await download(owner, document.id);
    assert.equal(ownerDownload.status, 200);
    assert.equal(Buffer.from(await ownerDownload.arrayBuffer()).equals(Buffer.from([9, 8, 7])), true);
    assert.equal((await download(member, document.id)).status, 404);
  });

  it('stores production-style objects privately and keeps existing local files readable', async () => {
    const owner = await register('Object Owner');
    const memberPhone = nextPhone();
    await addMember(owner, 'Object Member', memberPhone);
    const member = await register('Object Member', memberPhone);
    const localDocument = await createDocument(owner, 'Local paper');
    assert.equal((await upload(owner, localDocument.id, 'local.pdf', 'application/pdf', [1, 1, 1])).status, 200);
    const localStored = await ok<Doc>(owner, `/api/v1/documents/${localDocument.id}`);
    assert.equal(localStored.storageUrl.startsWith('local:'), true);

    const store = memoryStore();
    setObjectStoreForTests(store);
    process.env.STORAGE_PROVIDER = 's3';
    const objectDocument = await createDocument(owner, 'Object paper');
    assert.equal((await upload(owner, objectDocument.id, 'object.pdf', 'application/pdf', [4, 5, 6])).status, 200);
    const stored = await ok<Doc>(owner, `/api/v1/documents/${objectDocument.id}`);
    assert.equal(stored.storageUrl.startsWith('object:'), true);
    assert.equal(store.objects.size, 1);
    const ownerDownload = await download(owner, objectDocument.id);
    assert.equal(ownerDownload.status, 200);
    assert.equal(Buffer.from(await ownerDownload.arrayBuffer()).equals(Buffer.from([4, 5, 6])), true);
    assert.equal((await download(member, objectDocument.id)).status, 404);
    assert.equal((await download(owner, localDocument.id)).status, 200);

    const key = stored.storageUrl.slice('object:'.length);
    store.objects.delete(key);
    assert.equal((await download(owner, objectDocument.id)).status, 404);

    setObjectStoreForTests(null);
    delete process.env.STORAGE_PROVIDER;
  });

  it('does not leave an object behind when upload or the database update fails', async () => {
    const owner = await register('Failure Owner');
    const store = memoryStore({ failPut: true });
    setObjectStoreForTests(store);
    process.env.STORAGE_PROVIDER = 's3';
    const failedUpload = await createDocument(owner, 'Failed upload');
    assert.equal((await upload(owner, failedUpload.id, 'fail.pdf', 'application/pdf', [1, 2, 3])).status, 503);
    assert.equal(store.objects.size, 0);

    const working = memoryStore();
    setObjectStoreForTests(working);
    const document = await createDocument(owner, 'Failed update');
    const original = prisma.document.update.bind(prisma.document);
    prisma.document.update = (async () => {
      throw new Error('forced database failure');
    }) as unknown as typeof prisma.document.update;
    try {
      assert.equal((await upload(owner, document.id, 'rollback.pdf', 'application/pdf', [1, 2, 3])).status, 500);
      assert.equal(working.objects.size, 0);
    } finally {
      prisma.document.update = original;
    }

    setObjectStoreForTests(memoryStore({ failRead: true }));
    const unavailable = await createDocument(owner, 'Unavailable');
    await prisma.document.update({
      where: { id: unavailable.id },
      data: { storageUrl: `object:${(await ok<Doc>(owner, `/api/v1/documents/${unavailable.id}`)).familyId}/${unavailable.id}/missing.pdf`, fileSizeBytes: 3 },
    });
    assert.equal((await download(owner, unavailable.id)).status, 503);

    setObjectStoreForTests(null);
    delete process.env.STORAGE_PROVIDER;
  });

  it('keeps archived files until purge and restores a backed-up local file under the same permissions', async () => {
    const owner = await register('Restore Owner');
    const stranger = await register('Restore Stranger');
    const document = await createDocument(owner, 'Restore paper');
    assert.equal((await upload(owner, document.id, 'restore.pdf', 'application/pdf', [3, 3, 3])).status, 200);
    const stored = await ok<Doc>(owner, `/api/v1/documents/${document.id}`);
    const relative = stored.storageUrl.slice('local:'.length);
    const source = path.resolve(process.cwd(), 'data', 'uploads', relative);
    const backupDir = await mkdtemp(path.join(tmpdir(), 'familyos-vault-'));
    const backupFile = path.join(backupDir, 'restore.pdf');
    await writeFile(backupFile, await readFile(source));
    await rm(source);

    assert.equal((await download(owner, document.id)).status, 404);
    await writeFile(source, await readFile(backupFile));
    assert.equal((await download(owner, document.id)).status, 200);
    assert.equal((await download(stranger, document.id)).status, 404);

    await ok(owner, `/api/v1/documents/${document.id}`, { method: 'DELETE' });
    assert.equal((await download(owner, document.id)).status, 404);
    await ok(owner, `/api/v1/documents/${document.id}/restore`, { method: 'POST' });
    assert.equal((await download(owner, document.id)).status, 200);
    await ok(owner, `/api/v1/documents/${document.id}`, { method: 'DELETE' });
    await ok(owner, `/api/v1/documents/${document.id}/purge`, { method: 'POST' });
    await assert.rejects(() => readFile(source));
    await rm(backupDir, { recursive: true, force: true });
  });
});

async function register(fullName: string, mobile = nextPhone()): Promise<Auth> {
  return ok<Auth>(null, '/api/v1/auth/register', {
    method: 'POST',
    body: JSON.stringify({ fullName, mobile, email: `${mobile}@example.test`, password }),
  });
}

async function addMember(auth: Auth, fullName: string, mobile: string): Promise<void> {
  await ok(auth, '/api/v1/families/members', {
    method: 'POST',
    body: JSON.stringify({ fullName, relationship: 'SPOUSE', mobile }),
  });
}

async function createDocument(auth: Auth, fileName: string): Promise<Doc> {
  return ok<Doc>(auth, '/api/v1/documents', {
    method: 'POST',
    body: JSON.stringify({ fileName, documentType: 'OTHER', visibility: 'PRIVATE' }),
  });
}

async function upload(auth: Auth, documentId: string, fileName: string, type: string, bytes: Buffer | number[]): Promise<{ status: number; body: unknown }> {
  const body = new FormData();
  const payload = bytes instanceof Buffer ? Uint8Array.from(bytes) : Uint8Array.from(bytes);
  body.append('file', new Blob([payload], { type }), fileName);
  return call(auth, `/api/v1/documents/${documentId}/upload`, { method: 'POST', body });
}

async function download(auth: Auth, documentId: string): Promise<Response> {
  return fetch(`${base}/api/v1/documents/${documentId}/download`, {
    headers: { authorization: `Bearer ${auth.accessToken}` },
  });
}

async function ok<T>(auth: Auth | null, pathName: string, init?: RequestInit): Promise<T> {
  const response = await call(auth, pathName, init);
  assert.equal(response.status < 300, true, `${init?.method ?? 'GET'} ${pathName} -> ${response.status} ${JSON.stringify(response.body)}`);
  return response.body as T;
}

async function call(auth: Auth | null, pathName: string, init: RequestInit = {}): Promise<{ status: number; body: unknown }> {
  const headers = new Headers(init.headers);
  if (auth) headers.set('authorization', `Bearer ${auth.accessToken}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const response = await fetch(`${base}${pathName}`, { ...init, headers });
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
  return `5${String(Date.now()).slice(-8)}${phones % 10}`;
}
