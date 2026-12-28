import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { resetRateLimits } from './middleware/rate-limit.js';
import { clearTestEmailDeliveries, takeTestEmailDelivery } from './modules/auth/email.delivery.js';
import { hashOtp } from './modules/auth/otp-hash.js';
import { clearTestRecoveryDeliveries, takeTestRecoveryDelivery } from './modules/auth/password-reset.delivery.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string | null; emailVerifiedAt: string | null; mobile: string | null };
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
  delete process.env.EMAIL_DELIVERY_FORCE_FAIL;
  delete process.env.RATE_LIMIT_TEST;
  resetRateLimits();
  if (!server) return;
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe('email verification', () => {
  it('creates an unverified account, verifies the emailed code, and rejects reused or foreign codes', async () => {
    clearTestEmailDeliveries();
    const mobile = nextPhone();
    const email = `${mobile}@example.test`;
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Verify Me', mobile, email, password }),
    });
    assert.equal(created.user.emailVerifiedAt, null);
    const delivered = takeTestEmailDelivery();
    assert.equal(delivered?.purpose, 'email-verification');
    assert.equal(delivered?.destination, email);
    assert.equal(/\b\d{6}\b/.test(JSON.stringify(created)), false);
    const issued = await prisma.emailVerificationToken.findFirst({
      where: { userId: created.user.id },
      orderBy: { createdAt: 'desc' },
    });
    assert.ok(issued);
    assert.equal(Math.abs(issued.createdAt.getTime() - Date.now()) < 10_000, true);
    assert.equal(issued.expiresAt.getTime() > Date.now(), true);

    assert.equal((await call(created, '/api/v1/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ code: '000000' }),
    })).status, 400);

    const otherMobile = nextPhone();
    const other = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Other User', mobile: otherMobile, email: `${otherMobile}@example.test`, password }),
    });
    const otherCode = takeTestEmailDelivery();
    assert.equal((await call(created, '/api/v1/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ code: otherCode?.code }),
    })).status, 400);
    const stillOther = await ok<{ emailVerifiedAt: string | null }>(other, '/api/v1/auth/me');
    assert.equal(stillOther.emailVerifiedAt, null);

    const verified = await ok<{ emailVerifiedAt: string | null }>(created, '/api/v1/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ code: delivered?.code }),
    });
    assert.equal(typeof verified.emailVerifiedAt, 'string');
    await prisma.user.update({ where: { id: created.user.id }, data: { emailVerifiedAt: null } });
    assert.equal((await call(created, '/api/v1/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ code: delivered?.code }),
    })).status, 400);
  });

  it('rejects expired codes, excessive attempts, reset codes, and enforces resend cooldown', async () => {
    clearTestEmailDeliveries();
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Expiry User', mobile, email: `${mobile}@example.test`, password }),
    });
    const first = takeTestEmailDelivery();
    assert.ok(first?.code);

    await ok(created, '/api/v1/auth/email/resend', { method: 'POST' });
    assert.equal(takeTestEmailDelivery(), null);

    await prisma.emailVerificationToken.updateMany({
      where: { userId: created.user.id },
      data: { createdAt: new Date(Date.now() - 120_000) },
    });
    await ok(created, '/api/v1/auth/email/resend', { method: 'POST' });
    const resent = takeTestEmailDelivery();
    assert.ok(resent?.code);

    await prisma.emailVerificationToken.updateMany({
      where: { userId: created.user.id, consumedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    assert.equal((await call(created, '/api/v1/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ code: resent.code }),
    })).status, 400);

    await prisma.emailVerificationToken.updateMany({
      where: { userId: created.user.id },
      data: { createdAt: new Date(Date.now() - 120_000), expiresAt: new Date(Date.now() + 60_000), consumedAt: null, attempts: 0 },
    });
    await ok(created, '/api/v1/auth/email/resend', { method: 'POST' });
    const fresh = takeTestEmailDelivery();
    assert.ok(fresh?.code);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      assert.equal((await call(created, '/api/v1/auth/email/verify', {
        method: 'POST',
        body: JSON.stringify({ code: '111111' }),
      })).status, 400);
    }
    assert.equal((await call(created, '/api/v1/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ code: fresh.code }),
    })).status, 400);

    clearTestRecoveryDeliveries();
    await prisma.user.update({ where: { id: created.user.id }, data: { emailVerifiedAt: new Date() } });
    await ok(null, '/api/v1/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: created.user.email }) });
    const reset = takeTestRecoveryDelivery();
    assert.ok(reset?.code);
    await prisma.user.update({ where: { id: created.user.id }, data: { emailVerifiedAt: null } });
    assert.equal((await call(created, '/api/v1/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ code: reset.code }),
    })).status, 400);
  });

  it('requires a password to change email, verifies the new address, and keeps mobile recovery', async () => {
    const mobileOnly = nextPhone();
    const hash = await bcrypt.hash(password, 12);
    await prisma.user.create({ data: { fullName: 'Mobile Only', mobile: mobileOnly, passwordHash: hash } });
    const signedIn = await ok<Auth>(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile: mobileOnly, password }),
    });
    assert.equal(signedIn.user.email, null);

    assert.equal((await call(null, '/api/v1/auth/email/change', {
      method: 'POST',
      body: JSON.stringify({ email: `${mobileOnly}@example.test`, password }),
    })).status, 401);
    assert.equal((await call(signedIn, '/api/v1/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ email: `${mobileOnly}@example.test` }),
    })).status, 400);
    assert.equal((await call(signedIn, '/api/v1/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ email: `${mobileOnly}@example.test`, password: 'wrong-password' }),
    })).status, 401);

    clearTestEmailDeliveries();
    const added = `${mobileOnly}@example.test`;
    const updated = await ok<{ email: string | null; emailVerifiedAt: string | null; mobile: string | null }>(signedIn, '/api/v1/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ email: added, password }),
    });
    assert.equal(updated.email, added);
    assert.equal(updated.emailVerifiedAt, null);
    assert.equal(updated.mobile, mobileOnly);
    const verification = takeTestEmailDelivery();
    assert.equal(verification?.destination, added);

    const changed = `changed-${mobileOnly}@example.test`;
    clearTestEmailDeliveries();
    const replaced = await ok<{ email: string | null; emailVerifiedAt: string | null }>(signedIn, '/api/v1/auth/email/change', {
      method: 'POST',
      body: JSON.stringify({ email: changed, password }),
    });
    assert.equal(replaced.email, changed);
    assert.equal(replaced.emailVerifiedAt, null);
    const changedDelivery = takeTestEmailDelivery();
    assert.equal(changedDelivery?.destination, changed);
    assert.equal((await call(signedIn, '/api/v1/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ code: verification?.code }),
    })).status, 400);
    const verified = await ok<{ emailVerifiedAt: string | null }>(signedIn, '/api/v1/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ code: changedDelivery?.code }),
    });
    assert.equal(typeof verified.emailVerifiedAt, 'string');

    clearTestRecoveryDeliveries();
    await ok(null, '/api/v1/auth/forgot-password', { method: 'POST', body: JSON.stringify({ mobile: mobileOnly }) });
    const mobileRecovery = takeTestRecoveryDelivery();
    assert.equal(mobileRecovery?.channel, 'mobile');
    assert.equal(mobileRecovery?.destination, mobileOnly);
  });

  it('does not send recovery codes to unverified email, unknown email, or leak provider failures', async () => {
    clearTestEmailDeliveries();
    clearTestRecoveryDeliveries();
    const mobile = nextPhone();
    const email = `${mobile}@example.test`;
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Unverified Recovery', mobile, email, password }),
    });
    takeTestEmailDelivery();

    const unknown = await ok<{ message: string }>(null, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: `missing-${nextPhone()}@example.test` }),
    });
    const unverified = await ok<{ message: string }>(null, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    assert.equal(unverified.message, unknown.message);
    assert.equal(takeTestRecoveryDelivery(), null);
    assert.equal(/\b\d{6}\b/.test(JSON.stringify(unverified)), false);
    await prisma.passwordResetToken.create({
      data: {
        userId: created.user.id,
        tokenHash: hashOtp('654321'),
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    assert.equal((await call(null, '/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, code: '654321', password: 'password2' }),
    })).status, 400);

    process.env.EMAIL_DELIVERY_FORCE_FAIL = 'quota';
    await prisma.emailVerificationToken.updateMany({
      where: { userId: created.user.id },
      data: { createdAt: new Date(Date.now() - 120_000) },
    });
    const quota = await ok<{ delivered: boolean; message: string; otp?: string }>(created, '/api/v1/auth/email/resend', { method: 'POST' });
    assert.equal(quota.delivered, false);
    assert.equal(quota.otp, undefined);
    assert.equal(/\b\d{6}\b/.test(JSON.stringify(quota)), false);
    const stillUnverified = await ok<{ emailVerifiedAt: string | null }>(created, '/api/v1/auth/me');
    assert.equal(stillUnverified.emailVerifiedAt, null);

    process.env.EMAIL_DELIVERY_FORCE_FAIL = 'unavailable';
    await prisma.emailVerificationToken.updateMany({
      where: { userId: created.user.id },
      data: { createdAt: new Date(Date.now() - 120_000) },
    });
    const unavailable = await ok<{ delivered: boolean }>(created, '/api/v1/auth/email/resend', { method: 'POST' });
    assert.equal(unavailable.delivered, false);
    delete process.env.EMAIL_DELIVERY_FORCE_FAIL;
  });

  it('rate limits verification attempts when the test flag is on', async () => {
    process.env.RATE_LIMIT_TEST = '1';
    resetRateLimits();
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Limit User', mobile, email: `${mobile}@example.test`, password }),
    });
    let limited = false;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const response = await call(created, '/api/v1/auth/email/verify', {
        method: 'POST',
        body: JSON.stringify({ code: '222222' }),
      });
      if (response.status === 429) limited = true;
    }
    assert.equal(limited, true);
    delete process.env.RATE_LIMIT_TEST;
    resetRateLimits();
  });
});

function nextPhone(): string {
  phones += 1;
  return `5${String(Date.now()).slice(-8)}${phones % 10}`;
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
