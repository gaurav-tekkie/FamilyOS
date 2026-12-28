import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import bcrypt from 'bcryptjs';
import { app } from './app.js';
import { prisma } from './config/prisma.js';
import { clearTestEmailDeliveries, takeTestEmailDelivery } from './modules/auth/email.delivery.js';
import { clearTestRecoveryDeliveries, takeTestRecoveryDelivery } from './modules/auth/password-reset.delivery.js';
import { applyTestMigrations } from './test/migrate.js';

const password = 'password1';
let base = '';
let server: ReturnType<typeof app.listen>;
let phones = 0;

type Auth = { accessToken: string; refreshToken: string; user: { id: string; email: string | null; mobile: string | null } };
type Family = { id: string };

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

describe('registration contact details', () => {
  it('requires a valid email and mobile, rejects duplicates, and keeps the session usable', async () => {
    const mobile = nextPhone();
    const email = `${mobile}@example.test`;
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Both Contacts', mobile, email: `  ${email.toUpperCase()}  `, password }),
    });
    assert.equal(created.user.email, email);
    assert.equal(created.user.mobile, mobile);
    assert.equal((await call(created, '/api/v1/auth/me')).status, 200);
    assert.equal((await call(null, '/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: created.refreshToken }),
    })).status, 200);

    assert.equal((await call(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'No Email', mobile: nextPhone(), password }),
    })).status, 400);
    assert.equal((await call(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'No Mobile', email: `${nextPhone()}@example.test`, password }),
    })).status, 400);
    assert.equal((await call(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Bad Email', mobile: nextPhone(), email: 'not-an-email', password }),
    })).status, 400);
    assert.equal((await call(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Bad Mobile', mobile: '123', email: `${nextPhone()}@example.test`, password }),
    })).status, 400);
    assert.equal((await call(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Duplicate Email', mobile: nextPhone(), email, password }),
    })).status, 409);
    assert.equal((await call(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Duplicate Mobile', mobile, email: `${nextPhone()}@example.test`, password }),
    })).status, 409);

    const enabled = await ok<{ deviceToken: string }>(created, '/api/v1/auth/device-login/enable', { method: 'POST' });
    const biometric = await ok<Auth>(null, '/api/v1/auth/device-login', {
      method: 'POST',
      body: JSON.stringify({ deviceToken: enabled.deviceToken }),
    });
    assert.equal(biometric.user.id, created.user.id);
  });

  it('lets existing single-contact accounts sign in and add an email without joining by an unverified address', async () => {
    const mobileOnly = nextPhone();
    const emailOnly = `legacy-${nextPhone()}@example.test`;
    const hash = await bcrypt.hash(password, 12);
    await prisma.user.create({ data: { fullName: 'Mobile Legacy', mobile: mobileOnly, passwordHash: hash } });
    await prisma.user.create({ data: { fullName: 'Email Legacy', email: emailOnly, passwordHash: hash } });

    const mobileLogin = await ok<Auth>(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile: mobileOnly, password }),
    });
    assert.equal(mobileLogin.user.email, null);
    const addedEmail = `${mobileOnly}@example.test`;
    const updated = await ok<{ email: string | null; mobile: string | null }>(mobileLogin, '/api/v1/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ email: addedEmail, password }),
    });
    assert.equal(updated.email, addedEmail);
    assert.equal(updated.mobile, mobileOnly);
    assert.equal((await call(null, '/api/v1/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ email: `${nextPhone()}@example.test` }),
    })).status, 401);

    const emailLogin = await ok<Auth>(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: emailOnly, password }),
    });
    assert.equal(emailLogin.user.mobile, null);
    const stranger = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Other Person', mobile: nextPhone(), email: `${nextPhone()}@example.test`, password }),
    });
    await ok(stranger, '/api/v1/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ email: `${nextPhone()}@example.test`, password }),
    });
    const stillOriginal = await ok<{ email: string | null }>(emailLogin, '/api/v1/auth/me');
    assert.equal(stillOriginal.email, emailOnly);

    clearTestRecoveryDeliveries();
    const unknown = await ok<{ message: string }>(null, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: `missing-${nextPhone()}@example.test` }),
    });
    const unverified = await ok<{ message: string }>(null, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: addedEmail }),
    });
    assert.equal(unverified.message, unknown.message);
    assert.equal(takeTestRecoveryDelivery(), null);

    clearTestEmailDeliveries();
    await prisma.emailVerificationToken.updateMany({
      where: { userId: mobileLogin.user.id },
      data: { createdAt: new Date(Date.now() - 120_000) },
    });
    await ok(mobileLogin, '/api/v1/auth/email/resend', { method: 'POST' });
    const verification = takeTestEmailDelivery();
    assert.equal(verification?.destination, addedEmail);
    await ok(mobileLogin, '/api/v1/auth/email/verify', {
      method: 'POST',
      body: JSON.stringify({ code: verification?.code }),
    });
    clearTestRecoveryDeliveries();
    const known = await ok<{ message: string }>(null, '/api/v1/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: addedEmail }),
    });
    assert.equal(known.message, unknown.message);
    assert.equal(/\b\d{6}\b/.test(JSON.stringify(known)), false);
    const delivered = takeTestRecoveryDelivery();
    assert.equal(delivered?.channel, 'email');
    assert.equal(delivered?.destination, addedEmail);

    const owner = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Invite Owner', mobile: nextPhone(), email: `${nextPhone()}@example.test`, password }),
    });
    const invitedMobile = nextPhone();
    const invitedEmail = `${invitedMobile}@example.test`;
    await ok(owner, '/api/v1/families/members', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Invited Person', relationship: 'SPOUSE', mobile: invitedMobile, email: invitedEmail }),
    });
    const ownerFamily = await ok<Family>(owner, '/api/v1/families/current');
    const joined = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Invited Person', mobile: invitedMobile, email: `${nextPhone()}@example.test`, password }),
    });
    assert.equal((await ok<Family>(joined, '/api/v1/families/current')).id, ownerFamily.id);

    const emailProfile = `${nextPhone()}@example.test`;
    await ok(owner, '/api/v1/families/members', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Email Profile', relationship: 'SIBLING', email: emailProfile }),
    });
    const separate = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Email Profile', mobile: nextPhone(), email: emailProfile, password }),
    });
    assert.notEqual((await ok<Family>(separate, '/api/v1/families/current')).id, ownerFamily.id);
  });
});

function nextPhone(): string {
  phones += 1;
  return `7${String(Date.now()).slice(-8)}${phones % 10}`;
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
