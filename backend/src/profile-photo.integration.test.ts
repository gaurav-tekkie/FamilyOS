import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { AppError } from './utils/app-error.js';
import { setObjectStoreForTests, type ObjectStore } from './modules/documents/object-storage.js';
import { migrateLocalPhotos } from './modules/families/photo-migration.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x01]);
const jpeg2 = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00, 0x02]);
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; user: { id: string; photoUrl: string | null } };
type Member = { id: string; userId: string | null; photoUrl: string | null };

function memoryStore(options: { failPut?: boolean; failDelete?: boolean; tamperGet?: boolean } = {}): ObjectStore & { objects: Map<string, Buffer> } {
  const objects = new Map<string, Buffer>();
  return {
    objects,
    async put(key, bytes) {
      if (options.failPut) throw new AppError(503, 'Service Unavailable', 'Profile photo storage is unavailable');
      objects.set(key, Buffer.from(bytes));
    },
    async get(key) {
      const bytes = objects.get(key);
      if (!bytes) throw new AppError(404, 'Not Found', 'Photo not found');
      return options.tamperGet ? Buffer.from('tampered') : bytes;
    },
    async exists(key) {
      return objects.has(key);
    },
    async delete(key) {
      if (options.failDelete) throw new AppError(503, 'Service Unavailable', 'Profile photo storage is unavailable');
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

describe('profile photo storage', () => {
  it('uploads, reads, replaces, and deletes a local profile photo', async () => {
    const owner = await register('Photo Owner');
    assert.equal((await uploadUser(owner, jpeg)).status, 200);
    const stored = await ok<Auth['user']>(owner, '/api/v1/auth/me');
    assert.equal(stored.photoUrl?.startsWith('local:profile-photos/'), true);
    const first = await downloadUser(owner);
    assert.equal(first.status, 200);
    assert.equal(Buffer.from(await first.arrayBuffer()).equals(jpeg), true);

    assert.equal((await uploadUser(owner, jpeg2)).status, 200);
    const replaced = await downloadUser(owner);
    assert.equal(Buffer.from(await replaced.arrayBuffer()).equals(jpeg2), true);

    assert.equal((await call(owner, '/api/v1/auth/me/photo', { method: 'DELETE' })).status, 204);
    assert.equal((await downloadUser(owner)).status, 404);
    assert.equal((await call(owner, '/api/v1/auth/me/photo', { method: 'DELETE' })).status, 204);

    const [left, right] = await Promise.all([uploadUser(owner, jpeg), uploadUser(owner, jpeg2)]);
    assert.equal([left.status, right.status].includes(200), true);
    assert.equal((await downloadUser(owner)).status, 200);
  });

  it('rejects an invalid type, an oversized photo, and an unauthenticated upload', async () => {
    const owner = await register('Photo Rules');
    assert.equal((await uploadUser(owner, Buffer.from('not-an-image'), 'application/pdf', 'photo.pdf')).status, 400);
    assert.equal((await uploadUser(owner, Buffer.alloc(5 * 1024 * 1024 + 1))).status, 400);
    const body = new FormData();
    body.append('file', new Blob([Uint8Array.from(jpeg)], { type: 'image/jpeg' }), 'photo.jpg');
    assert.equal((await fetch(`${base}/api/v1/auth/me/photo`, { method: 'POST', body })).status, 401);
  });

  it('keeps member photos inside the household and blocks another member from replacing them', async () => {
    const owner = await register('Member Photo Owner');
    const memberPhone = nextPhone();
    const profile = await addMember(owner, 'Photo Member', memberPhone);
    const member = await register('Photo Member', memberPhone);
    const stranger = await register('Photo Stranger');
    assert.equal((await uploadMember(owner, profile.id, jpeg)).status, 200);
    assert.equal((await downloadMember(owner, profile.id)).status, 200);
    assert.equal((await downloadMember(member, profile.id)).status, 200);
    assert.equal((await downloadMember(stranger, profile.id)).status, 404);
    assert.equal((await uploadMember(member, (await ownProfile(owner)).id, jpeg2)).status, 403);
  });

  it('reads an existing local photo and an object-storage photo', async () => {
    const owner = await register('Legacy Photo');
    const relative = `users/${owner.user.id}/photo.jpg`;
    const folder = path.resolve(process.cwd(), 'data', 'uploads', 'users', owner.user.id);
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, 'photo.jpg'), jpeg);
    await prisma.user.update({ where: { id: owner.user.id }, data: { photoUrl: `local:${relative}` } });
    const local = await downloadUser(owner);
    assert.equal(local.status, 200);
    assert.equal(Buffer.from(await local.arrayBuffer()).equals(jpeg), true);

    const store = memoryStore();
    setObjectStoreForTests(store);
    process.env.STORAGE_PROVIDER = 's3';
    assert.equal((await uploadUser(owner, jpeg2)).status, 200);
    const stored = await ok<Auth['user']>(owner, '/api/v1/auth/me');
    assert.equal(stored.photoUrl?.startsWith('object:profile-photos/'), true);
    assert.equal((await downloadUser(owner)).status, 200);
    const key = stored.photoUrl!.slice('object:'.length);
    store.objects.delete(key);
    assert.equal((await downloadUser(owner)).status, 404);
    setObjectStoreForTests(null);
    delete process.env.STORAGE_PROVIDER;
  });

  it('keeps the previous photo when storage or the database update fails', async () => {
    const owner = await register('Photo Failure');
    assert.equal((await uploadUser(owner, jpeg)).status, 200);
    const store = memoryStore({ failPut: true });
    setObjectStoreForTests(store);
    process.env.STORAGE_PROVIDER = 's3';
    assert.equal((await uploadUser(owner, jpeg2)).status, 503);
    setObjectStoreForTests(null);
    delete process.env.STORAGE_PROVIDER;
    assert.equal(Buffer.from(await (await downloadUser(owner)).arrayBuffer()).equals(jpeg), true);

    const working = memoryStore();
    setObjectStoreForTests(working);
    process.env.STORAGE_PROVIDER = 's3';
    const original = prisma.user.updateMany.bind(prisma.user);
    prisma.user.updateMany = (async () => {
      throw new Error('forced photo database failure');
    }) as unknown as typeof prisma.user.updateMany;
    try {
      assert.equal((await uploadUser(owner, jpeg2)).status, 500);
      assert.equal(working.objects.size, 0);
    } finally {
      prisma.user.updateMany = original;
    }
    setObjectStoreForTests(null);
    delete process.env.STORAGE_PROVIDER;
    assert.equal(Buffer.from(await (await downloadUser(owner)).arrayBuffer()).equals(jpeg), true);
  });

  it('cleans the previous object after replacement and still deletes when cleanup fails', async () => {
    const owner = await register('Photo Cleanup');
    const store = memoryStore();
    setObjectStoreForTests(store);
    process.env.STORAGE_PROVIDER = 's3';
    assert.equal((await uploadUser(owner, jpeg)).status, 200);
    assert.equal(store.objects.size, 1);
    assert.equal((await uploadUser(owner, jpeg2)).status, 200);
    assert.equal(store.objects.size, 1);

    const failing = memoryStore({ failDelete: true });
    for (const [key, value] of store.objects) failing.objects.set(key, value);
    setObjectStoreForTests(failing);
    assert.equal((await call(owner, '/api/v1/auth/me/photo', { method: 'DELETE' })).status, 204);
    assert.equal((await downloadUser(owner)).status, 404);
    setObjectStoreForTests(null);
    delete process.env.STORAGE_PROVIDER;
  });

  it('migrates a local photo only after a verified copy and leaves the local file in place', async () => {
    const owner = await register('Photo Migrate');
    const relative = `users/${owner.user.id}/photo.jpg`;
    const folder = path.resolve(process.cwd(), 'data', 'uploads', 'users', owner.user.id);
    await mkdir(folder, { recursive: true });
    await writeFile(path.join(folder, 'photo.jpg'), jpeg);
    await prisma.user.update({ where: { id: owner.user.id }, data: { photoUrl: `local:${relative}` } });

    const dry = await migrateLocalPhotos(false);
    assert.equal(dry.dryRun, true);
    assert.equal((await prisma.user.findUnique({ where: { id: owner.user.id } }))?.photoUrl, `local:${relative}`);

    const failing = memoryStore({ failPut: true });
    setObjectStoreForTests(failing);
    const failed = await migrateLocalPhotos(true);
    assert.equal(failed.failed > 0, true);
    assert.equal((await prisma.user.findUnique({ where: { id: owner.user.id } }))?.photoUrl, `local:${relative}`);

    const tampered = memoryStore({ tamperGet: true });
    setObjectStoreForTests(tampered);
    const unverified = await migrateLocalPhotos(true);
    assert.equal(unverified.failed > 0, true);
    assert.equal((await prisma.user.findUnique({ where: { id: owner.user.id } }))?.photoUrl, `local:${relative}`);
    assert.equal((await downloadUser(owner)).status, 200);

    const store = memoryStore();
    setObjectStoreForTests(store);
    const migrated = await migrateLocalPhotos(true);
    assert.equal(migrated.copied > 0, true);
    const stored = await prisma.user.findUnique({ where: { id: owner.user.id } });
    assert.equal(stored?.photoUrl?.startsWith('object:profile-photos/'), true);
    process.env.STORAGE_PROVIDER = 's3';
    assert.equal((await downloadUser(owner)).status, 200);
    const retry = await migrateLocalPhotos(true);
    assert.equal((await prisma.user.findUnique({ where: { id: owner.user.id } }))?.photoUrl?.startsWith('object:profile-photos/'), true);
    assert.equal(retry.dryRun, false);
    setObjectStoreForTests(null);
    delete process.env.STORAGE_PROVIDER;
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

async function ownProfile(auth: Auth): Promise<Member> {
  const members = await ok<Member[]>(auth, '/api/v1/families/members');
  const profile = members.find((row) => row.userId === auth.user.id);
  assert.ok(profile);
  return profile;
}

async function uploadUser(auth: Auth, bytes: Buffer, type = 'image/jpeg', fileName = 'photo.jpg') {
  const body = new FormData();
  body.append('file', new Blob([Uint8Array.from(bytes)], { type }), fileName);
  return call(auth, '/api/v1/auth/me/photo', { method: 'POST', body });
}

async function uploadMember(auth: Auth, memberId: string, bytes: Buffer) {
  const body = new FormData();
  body.append('file', new Blob([Uint8Array.from(bytes)], { type: 'image/jpeg' }), 'photo.jpg');
  return call(auth, `/api/v1/families/members/${memberId}/photo`, { method: 'POST', body });
}

async function downloadUser(auth: Auth): Promise<Response> {
  return fetch(`${base}/api/v1/auth/me/photo`, { headers: { authorization: `Bearer ${auth.accessToken}` } });
}

async function downloadMember(auth: Auth, memberId: string): Promise<Response> {
  return fetch(`${base}/api/v1/families/members/${memberId}/photo`, { headers: { authorization: `Bearer ${auth.accessToken}` } });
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
  return `4${String(Date.now()).slice(-8)}${phones % 10}`;
}
