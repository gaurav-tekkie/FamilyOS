import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { assertJwtLifetimes, assertJwtSecret } from './jwt-secret.js';

describe('JWT secret and lifetime checks', () => {
  it('rejects short or weak secrets and oversized lifetimes', () => {
    assert.throws(() => assertJwtSecret('short-secret'));
    assert.throws(() => assertJwtSecret('secret'));
    assert.equal(assertJwtSecret('a'.repeat(32)).length, 32);
    assert.throws(() => assertJwtLifetimes(2 * 60 * 60, 30 * 24 * 60 * 60));
    assert.throws(() => assertJwtLifetimes(15 * 60, 15 * 60));
    assertJwtLifetimes(15 * 60, 30 * 24 * 60 * 60);
  });
});
