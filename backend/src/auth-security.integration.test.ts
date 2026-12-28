import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { app } from './app.js';
import { resetRateLimits } from './middleware/rate-limit.js';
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
  delete process.env.RATE_LIMIT_TEST;
  resetRateLimits();
  if (!server) return;
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

describe('authentication and API protection', () => {
  it('invalidates access and refresh tokens after logout', async () => {
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Logout User', mobile, email: `${mobile}@example.test`, password }),
    });
    assert.equal((await call(created, '/api/v1/auth/me')).status, 200);
    assert.equal((await call(created, '/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: created.refreshToken }),
    })).status, 204);
    assert.equal((await call(created, '/api/v1/auth/me')).status, 401);
    assert.equal((await call(null, '/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: created.refreshToken }),
    })).status, 401);
  });

  it('keeps another device signed in after logout', async () => {
    const mobile = nextPhone();
    const first = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Device One', mobile, email: `${mobile}@example.test`, password }),
    });
    const second = await ok<Auth>(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile, password }),
    });
    assert.equal((await call(first, '/api/v1/auth/logout', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: first.refreshToken }),
    })).status, 204);
    assert.equal((await call(first, '/api/v1/auth/me')).status, 401);
    assert.equal((await call(second, '/api/v1/auth/me')).status, 200);
    assert.equal((await call(null, '/api/v1/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken: second.refreshToken }),
    })).status, 200);
  });

  it('does not reveal whether a deleted account exists', async () => {
    const mobile = nextPhone();
    const created = await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Deleted User', mobile, email: `${mobile}@example.test`, password }),
    });
    assert.equal((await call(created, '/api/v1/auth/me', { method: 'DELETE' })).status, 204);
    const deleted = await call(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile, password }),
    });
    const unknown = await call(null, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ mobile: nextPhone(), password }),
    });
    assert.equal(deleted.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal((deleted.body as { detail?: string }).detail, (unknown.body as { detail?: string }).detail);
  });

  it('accepts a web refresh cookie and rejects a cookie refresh without the web client header', async () => {
    const mobile = nextPhone();
    const login = await fetch(`${base}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-familyos-client': 'web' },
      body: JSON.stringify({ fullName: 'Web User', mobile, email: `${mobile}@example.test`, password }),
    });
    assert.equal(login.status, 201);
    const body = await login.json() as { accessToken?: string; refreshToken?: string };
    assert.equal(typeof body.accessToken, 'string');
    assert.equal(body.refreshToken, undefined);
    const cookie = login.headers.get('set-cookie') ?? '';
    assert.equal(cookie.includes('familyos_refresh='), true);
    assert.equal(cookie.toLowerCase().includes('httponly'), true);
    assert.equal(cookie.toLowerCase().includes('samesite=lax'), true);
    assert.equal(cookie.includes('Path=/api/v1/auth'), true);
    assert.equal(/Max-Age=\d+/.test(cookie), true);
    assert.equal(cookie.includes('Domain='), false);

    const blocked = await fetch(`${base}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: JSON.stringify({}),
    });
    assert.equal(blocked.status, 401);

    const untrusted = await fetch(`${base}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        cookie,
        origin: 'https://evil.example',
        'x-familyos-client': 'web',
      },
      body: JSON.stringify({}),
    });
    assert.equal(untrusted.status, 403);

    const refreshed = await fetch(`${base}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie, 'x-familyos-client': 'web' },
      body: JSON.stringify({}),
    });
    assert.equal(refreshed.status, 200);
    const refreshedBody = await refreshed.json() as { refreshToken?: string };
    assert.equal(refreshedBody.refreshToken, undefined);
    const rotated = refreshed.headers.get('set-cookie') ?? '';
    assert.equal(rotated.includes('familyos_refresh='), true);
    assert.notEqual(rotated, cookie);

    const reused = await fetch(`${base}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie, 'x-familyos-client': 'web' },
      body: JSON.stringify({}),
    });
    assert.equal(reused.status, 401);

    const logout = await fetch(`${base}/api/v1/auth/logout`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${body.accessToken}`,
        cookie: rotated,
        'x-familyos-client': 'web',
      },
    });
    assert.equal(logout.status, 204);
    const cleared = logout.headers.get('set-cookie') ?? '';
    assert.equal(cleared.includes('Max-Age=0'), true);
    const afterLogout = await fetch(`${base}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', cookie: rotated, 'x-familyos-client': 'web' },
      body: JSON.stringify({}),
    });
    assert.equal(afterLogout.status, 401);
  });

  it('rate limits repeated login attempts', async () => {
    process.env.RATE_LIMIT_TEST = '1';
    resetRateLimits();
    const mobile = nextPhone();
    await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Limit User', mobile, email: `${mobile}@example.test`, password }),
    });
    let limited = 0;
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const response = await call(null, '/api/v1/auth/login', {
        method: 'POST',
        body: JSON.stringify({ mobile, password: 'wrong-password' }),
      });
      if (response.status === 429) limited += 1;
    }
    assert.equal(limited > 0, true);
    delete process.env.RATE_LIMIT_TEST;
    resetRateLimits();
  });

  it('does not let a spoofed forwarded IP bypass login rate limits', async () => {
    process.env.RATE_LIMIT_TEST = '1';
    resetRateLimits();
    const mobile = nextPhone();
    await ok<Auth>(null, '/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Proxy User', mobile, email: `${mobile}@example.test`, password }),
    });
    let limited = 0;
    for (let attempt = 0; attempt < 11; attempt += 1) {
      const response = await call(null, '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'x-forwarded-for': `203.0.113.${attempt}` },
        body: JSON.stringify({ mobile, password: 'wrong-password' }),
      });
      if (response.status === 429) limited += 1;
    }
    assert.equal(limited > 0, true);
    delete process.env.RATE_LIMIT_TEST;
    resetRateLimits();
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
  return { status: response.status, body: text ? JSON.parse(text) as unknown : null };
}

function nextPhone(): string {
  phones += 1;
  return `6${String(Date.now()).slice(-8)}${phones % 10}`;
}
