import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { clearTestEmailDeliveries, takeTestEmailDelivery } from './modules/auth/email.delivery.js';
import { clearTestRecoveryDeliveries, takeTestRecoveryDelivery } from './modules/auth/password-reset.delivery.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; refreshToken: string; user: { id: string } };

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

describe('password recovery', () => {
  it('uses a generic response, single-use codes, expiry, attempt limits, and session invalidation', async () => {
    clearTestRecoveryDeliveries();
    const mobile = nextPhone();
    const registered = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Reset User', mobile, email: `${mobile}@example.test`, password }),
    });

    const unknown = await ok<{ message: string }>(null, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ mobile: nextPhone() }),
    });
    const known = await ok<{ message: string }>(null, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ mobile }),
    });
    assert.equal(unknown.message, known.message);
    assert.equal(/\b\d{6}\b/.test(JSON.stringify(known)), false);
    const delivered = takeTestRecoveryDelivery();
    assert.ok(delivered?.code);
    assert.equal(delivered.channel, 'mobile');
    assert.equal(delivered.destination, mobile);

    assert.equal((await call(null, '/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ mobile, code: '000000', password: 'password2' }),
    })).status, 400);

    await prisma.passwordResetToken.updateMany({
      where: { userId: registered.user.id, usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    assert.equal((await call(null, '/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ mobile, code: delivered.code, password: 'password2' }),
    })).status, 400);

    await prisma.passwordResetToken.updateMany({ where: { userId: registered.user.id }, data: { createdAt: new Date(Date.now() - 120_000) } });
    await ok(null, '/api/v1/auth/forgot-password', { method: 'POST', body: JSON.stringify({ mobile }) });
    const fresh = takeTestRecoveryDelivery();
    assert.ok(fresh?.code);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      assert.equal((await call(null, '/api/v1/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ mobile, code: '111111', password: 'password2' }),
      })).status, 400);
    }
    assert.equal((await call(null, '/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ mobile, code: fresh.code, password: 'password2' }),
    })).status, 400);

    await prisma.passwordResetToken.updateMany({ where: { userId: registered.user.id }, data: { createdAt: new Date(Date.now() - 120_000) } });
    await ok(null, '/api/v1/auth/forgot-password', { method: 'POST', body: JSON.stringify({ mobile }) });
    const usable = takeTestRecoveryDelivery();
    assert.ok(usable?.code);
    await ok(null, '/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ mobile, code: usable.code, password: 'password2' }),
    });
    assert.equal((await call(null, '/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ mobile, code: usable.code, password: 'password3' }),
    })).status, 400);
    assert.equal((await call(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile, password }),
    })).status, 401);
    await ok(null, '/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ mobile, password: 'password2' }) });
    assert.equal((await call(null, '/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: registered.refreshToken }),
    })).status, 401);

    clearTestRecoveryDeliveries();
    const email = `reset-${Date.now()}@example.test`;
    clearTestEmailDeliveries();
    const emailAccount = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Email Reset', email, mobile: nextPhone(), password }),
    });
    const verification = takeTestEmailDelivery();
    assert.equal(verification?.purpose, 'email-verification');
    await ok(emailAccount, '/api/v1/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ code: verification?.code }),
    });
    clearTestRecoveryDeliveries();
    const unknownEmail = await ok<{ message: string }>(null, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: `missing-${Date.now()}@example.test` }),
    });
    const knownEmail = await ok<{ message: string }>(null, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    assert.equal(unknownEmail.message, knownEmail.message);
    const emailDelivery = takeTestRecoveryDelivery();
    assert.equal(emailDelivery?.channel, 'email');
    assert.equal(emailDelivery?.destination, email);
  });
});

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
