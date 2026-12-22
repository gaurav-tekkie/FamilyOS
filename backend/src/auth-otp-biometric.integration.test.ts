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

type Auth = { accessToken: string; refreshToken: string; user: { id: string } };
type OtpResult = { message: string; otp?: string };
type DeviceEnable = { deviceToken: string };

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
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address() as AddressInfo;
  base = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  delete process.env.REGISTER_OTP_ENABLED;
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe('registration without OTP', () => {
  it('creates an account without a registration code while OTP is disabled', async () => {
    delete process.env.REGISTER_OTP_ENABLED;
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Otp Off', mobile, password }),
    });
    assert.ok(created.accessToken);
    const otp = await call(null, '/api/v1/auth/register/otp', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Otp Off', mobile: nextPhone(), password }),
    });
    assert.equal(otp.status, 404);
  });
});

describe('registration OTP', () => {
  it('requires a valid code before creating the account', async () => {
    process.env.REGISTER_OTP_ENABLED = 'true';
    const mobile = nextPhone();
    const blocked = await call(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Otp On', mobile, password }),
    });
    assert.equal(blocked.status, 400);

    const sent = await ok<OtpResult>(null, '/api/v1/auth/register/otp', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Otp On', mobile, password }),
    });
    assert.equal(sent.otp?.length, 6);

    const wrong = await call(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Otp On', mobile, password, otp: '000000' }),
    });
    assert.equal(wrong.status, 400);

    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Otp On', mobile, password, otp: sent.otp }),
    });
    assert.ok(created.user.id);
    delete process.env.REGISTER_OTP_ENABLED;
  });
});

describe('biometric device login', () => {
  it('lets a signed-in user enable device login and sign in again after logout', async () => {
    delete process.env.REGISTER_OTP_ENABLED;
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Bio User', mobile, password }),
    });
    const enabled = await ok<DeviceEnable>(created, '/api/v1/auth/device-login/enable', { method: 'POST' });
    assert.ok(enabled.deviceToken);

    await ok(created, '/api/v1/auth/logout', { method: 'POST' });
    const again = await ok<Auth>(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: enabled.deviceToken }),
    });
    assert.equal(again.user.id, created.user.id);

    await ok(again, '/api/v1/auth/device-login/disable', { method: 'POST' });
    const denied = await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: enabled.deviceToken }),
    });
    assert.equal(denied.status, 401);
  });
});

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
  return `1${String(Date.now()).slice(-8)}${phones % 10}`;
}
