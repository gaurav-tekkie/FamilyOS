import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { refreshCookieHeader } from './refresh-cookie.js';

describe('refresh cookie flags', () => {
  it('sets HttpOnly, SameSite, Path, Max-Age, and Secure for production cookies', () => {
    const header = refreshCookieHeader('refresh-token', 2592000, true);
    assert.equal(header.includes('HttpOnly'), true);
    assert.equal(header.includes('SameSite=Lax'), true);
    assert.equal(header.includes('Path=/api/v1/auth'), true);
    assert.equal(header.includes('Max-Age=2592000'), true);
    assert.equal(header.includes('Secure'), true);
    assert.equal(header.includes('Domain='), false);
  });

  it('clears the cookie with Max-Age=0', () => {
    const header = refreshCookieHeader('', 0, true);
    assert.equal(header.includes('Max-Age=0'), true);
    assert.equal(header.includes('HttpOnly'), true);
  });
});
