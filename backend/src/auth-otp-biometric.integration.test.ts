import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import pg from 'pg';
import { app } from './app.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; refreshToken: string; user: { id: string } };
type OtpResult = { message: string; otp?: string };
type DeviceEnable = { deviceToken: string; enrollmentSecret: string };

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
      body: JSON.stringify({ fullName: 'Otp Off', mobile, email: `${mobile}@example.test`, password }),
    });
    assert.ok(created.accessToken);
    const otp = await call(null, '/api/v1/auth/register/otp', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Otp Off', mobile: nextPhone(), email: `${Date.now()}-${Math.floor(Math.random() * 1000)}@example.test`, password }),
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
      body: JSON.stringify({ fullName: 'Otp On', mobile, email: `${mobile}@example.test`, password }),
    });
    assert.equal(blocked.status, 400);

    const sent = await ok<OtpResult>(null, '/api/v1/auth/register/otp', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Otp On', mobile, email: `${mobile}@example.test`, password }),
    });
    assert.equal(sent.otp?.length, 6);

    const wrong = await call(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Otp On', mobile, email: `${mobile}@example.test`, password, otp: '000000' }),
    });
    assert.equal(wrong.status, 400);

    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Otp On', mobile, email: `${mobile}@example.test`, password, otp: sent.otp }),
    });
    assert.ok(created.user.id);
    delete process.env.REGISTER_OTP_ENABLED;
  });
});

describe('biometric device login', () => {
  it('revokes the current device credential on logout and leaves another device usable', async () => {
    delete process.env.REGISTER_OTP_ENABLED;
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Bio User', mobile, email: `${mobile}@example.test`, password }),
    });
    const first = await ok<DeviceEnable>(created, '/api/v1/auth/device-login/enable', { method: 'POST' });
    const secondSession = await ok<Auth>(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile, password }),
    });
    const second = await ok<DeviceEnable>(secondSession, '/api/v1/auth/device-login/enable', { method: 'POST' });
    assert.ok(first.deviceToken);
    assert.ok(second.deviceToken);

    await ok(created, '/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: created.refreshToken, deviceToken: first.deviceToken }),
    });
    const revoked = await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: first.deviceToken }),
    });
    assert.equal(revoked.status, 401);

    const other = await ok<Auth>(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: second.deviceToken }),
    });
    assert.equal(other.user.id, created.user.id);

    await ok(other, '/api/v1/auth/device-login/disable', { method: 'POST' });
    const denied = await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: second.deviceToken }),
    });
    assert.equal(denied.status, 401);
  });

  it('revokes every device credential after password reset and account deletion', async () => {
    delete process.env.REGISTER_OTP_ENABLED;
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Reset Bio', mobile, email: `${mobile}@example.test`, password }),
    });
    const enabled = await ok<DeviceEnable>(created, '/api/v1/auth/device-login/enable', { method: 'POST' });
    const { clearTestRecoveryDeliveries, takeTestRecoveryDelivery } = await import('./modules/auth/password-reset.delivery.js');
    clearTestRecoveryDeliveries();
    await ok(null, '/api/v1/auth/forgot-password', { method: 'POST', body: JSON.stringify({ mobile }) });
    const delivered = takeTestRecoveryDelivery();
    assert.ok(delivered?.code);
    await ok(null, '/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ mobile, code: delivered.code, password: 'password2' }),
    });
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: enabled.deviceToken }),
    })).status, 401);

    const signedIn = await ok<Auth>(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile, password: 'password2' }),
    });
    const again = await ok<DeviceEnable>(signedIn, '/api/v1/auth/device-login/enable', { method: 'POST' });
    assert.equal((await call(signedIn, '/api/v1/auth/me', { method: 'DELETE' })).status, 204);
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: again.deviceToken }),
    })).status, 401);
  });

  it('replaces the same-device credential on re-enrollment and leaves another device usable', async () => {
    delete process.env.REGISTER_OTP_ENABLED;
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Reenroll User', mobile, email: `${mobile}@example.test`, password }),
    });
    const first = await ok<DeviceEnable>(created, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const otherSession = await ok<Auth>(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile, password }),
    });
    const other = await ok<DeviceEnable>(otherSession, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({}),
    });

    const replaced = await ok<DeviceEnable>(created, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({ enrollmentSecret: first.enrollmentSecret }),
    });
    assert.notEqual(replaced.deviceToken, first.deviceToken);
    assert.notEqual(replaced.enrollmentSecret, first.enrollmentSecret);
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: first.deviceToken }),
    })).status, 401);
    const current = await ok<Auth>(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: replaced.deviceToken }),
    });
    assert.equal(current.user.id, created.user.id);
    const stillOther = await ok<Auth>(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: other.deviceToken }),
    });
    assert.equal(stillOther.user.id, created.user.id);
    assert.equal((await call(created, '/api/v1/auth/me')).status, 200);
    assert.equal((await call(null, '/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: created.refreshToken }),
    })).status, 200);
  });

  it('rejects a forged previous credential and keeps existing devices valid', async () => {
    delete process.env.REGISTER_OTP_ENABLED;
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Forge User', mobile, email: `${mobile}@example.test`, password }),
    });
    const first = await ok<DeviceEnable>(created, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const otherSession = await ok<Auth>(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile, password }),
    });
    const other = await ok<DeviceEnable>(otherSession, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({}),
    });

    const forged = await call(created, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({ previousDeviceToken: 'forged-device-token', enrollmentSecret: 'forged-enrollment-secret' }),
    });
    assert.equal(forged.status, 401);
    assert.equal(JSON.stringify(forged.body).includes(first.deviceToken), false);
    assert.equal(JSON.stringify(forged.body).includes(other.deviceToken), false);
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: first.deviceToken }),
    })).status, 200);
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: other.deviceToken }),
    })).status, 200);

    const ignoredId = await ok<DeviceEnable>(created, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({ deviceId: 'phone-2' }),
    });
    assert.ok(ignoredId.deviceToken);
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: first.deviceToken }),
    })).status, 200);
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: other.deviceToken }),
    })).status, 200);

    const strangerMobile = nextPhone();
    const stranger = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Other Account', mobile: strangerMobile, email: `${strangerMobile}@example.test`, password }),
    });
    const crossAccount = await call(stranger, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({ previousDeviceToken: first.deviceToken }),
    });
    assert.equal(crossAccount.status, 401);
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: first.deviceToken }),
    })).status, 200);
  });

  it('allows only one concurrent re-enrollment for the same credential', async () => {
    delete process.env.REGISTER_OTP_ENABLED;
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Concurrent User', mobile, email: `${mobile}@example.test`, password }),
    });
    const first = await ok<DeviceEnable>(created, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const attempts = await Promise.all([
      call(created, '/api/v1/auth/device-login/enable', {
        method: 'POST',
        body: JSON.stringify({ enrollmentSecret: first.enrollmentSecret }),
      }),
      call(created, '/api/v1/auth/device-login/enable', {
        method: 'POST',
        body: JSON.stringify({ enrollmentSecret: first.enrollmentSecret }),
      }),
    ]);
    const succeeded = attempts.filter((attempt) => attempt.status === 200);
    const failed = attempts.filter((attempt) => attempt.status === 401);
    assert.equal(succeeded.length, 1);
    assert.equal(failed.length, 1);
    const nextToken = (succeeded[0]?.body as DeviceEnable).deviceToken;
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: first.deviceToken }),
    })).status, 401);
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: nextToken }),
    })).status, 200);
  });

  it('revokes a re-enrolled credential on logout, password reset, and account deletion', async () => {
    delete process.env.REGISTER_OTP_ENABLED;
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Reenroll Revoke', mobile, email: `${mobile}@example.test`, password }),
    });
    const first = await ok<DeviceEnable>(created, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const replaced = await ok<DeviceEnable>(created, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({ enrollmentSecret: first.enrollmentSecret }),
    });
    await ok(created, '/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: created.refreshToken, deviceToken: replaced.deviceToken }),
    });
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: replaced.deviceToken }),
    })).status, 401);

    const signedIn = await ok<Auth>(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile, password }),
    });
    const enabled = await ok<DeviceEnable>(signedIn, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const again = await ok<DeviceEnable>(signedIn, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({ enrollmentSecret: enabled.enrollmentSecret }),
    });
    const { clearTestRecoveryDeliveries, takeTestRecoveryDelivery } = await import('./modules/auth/password-reset.delivery.js');
    clearTestRecoveryDeliveries();
    await ok(null, '/api/v1/auth/forgot-password', { method: 'POST', body: JSON.stringify({ mobile }) });
    const delivered = takeTestRecoveryDelivery();
    assert.ok(delivered?.code);
    await ok(null, '/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ mobile, code: delivered.code, password: 'password2' }),
    });
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: again.deviceToken }),
    })).status, 401);

    const afterReset = await ok<Auth>(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile, password: 'password2' }),
    });
    const last = await ok<DeviceEnable>(afterReset, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const latest = await ok<DeviceEnable>(afterReset, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({ enrollmentSecret: last.enrollmentSecret }),
    });
    assert.equal((await call(afterReset, '/api/v1/auth/me', { method: 'DELETE' })).status, 204);
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: latest.deviceToken }),
    })).status, 401);
  });

  it('disables biometric login on this device without revoking another device', async () => {
    delete process.env.REGISTER_OTP_ENABLED;
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Disable One', mobile, email: `${mobile}@example.test`, password }),
    });
    const first = await ok<DeviceEnable>(created, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    const otherSession = await ok<Auth>(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile, password }),
    });
    const other = await ok<DeviceEnable>(otherSession, '/api/v1/auth/device-login/enable', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    await ok(created, '/api/v1/auth/device-login/disable', {
      method: 'POST',
      body: JSON.stringify({ enrollmentSecret: first.enrollmentSecret, deviceToken: first.deviceToken }),
    });
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: first.deviceToken }),
    })).status, 401);
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: other.deviceToken }),
    })).status, 200);
    await ok(otherSession, '/api/v1/auth/device-login/disable', {
      method: 'POST',
      body: JSON.stringify({ allDevices: true }),
    });
    assert.equal((await call(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: other.deviceToken }),
    })).status, 401);
  });
});

describe('registration recovery privacy', () => {
  it('does not reveal an existing account or return a production OTP', async () => {
    process.env.REGISTER_OTP_ENABLED = 'true';
    const mobile = nextPhone();
    const sent = await ok<OtpResult>(null, '/api/v1/auth/register/otp', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Existing', mobile, email: `${mobile}@example.test`, password }),
    });
    await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Existing', mobile, email: `${mobile}@example.test`, password, otp: sent.otp }),
    });

    const duplicate = await call(null, '/api/v1/auth/register/otp', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Existing', mobile, email: `${mobile}@example.test`, password }),
    });
    assert.equal(duplicate.status, 200);
    assert.equal((duplicate.body as OtpResult).otp, undefined);
    assert.equal((duplicate.body as OtpResult).message, sent.message);

    const previousEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    process.env.REGISTER_OTP_DELIVERY_URL = 'http://127.0.0.1:9/unused';
    const production = await call(null, '/api/v1/auth/register/otp', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Prod User', mobile: nextPhone(), email: `${Date.now()}-${Math.floor(Math.random() * 1000)}@example.test`, password }),
    });
    process.env.NODE_ENV = previousEnv;
    delete process.env.REGISTER_OTP_DELIVERY_URL;
    delete process.env.REGISTER_OTP_ENABLED;
    assert.equal(production.status, 200);
    assert.equal((production.body as OtpResult).otp, undefined);
    assert.equal(/\b\d{6}\b/.test(JSON.stringify(production.body)), false);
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
