import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AppError } from '../../utils/app-error.js';
import { assertAllowedVaultFile, MAX_VAULT_FILE_BYTES, sanitizeFileName } from './vault-file.js';

describe('vault file validation', () => {
  it('keeps a safe file name and rejects path segments', () => {
    assert.equal(sanitizeFileName('Policy 2026.pdf'), 'Policy_2026.pdf');
    assert.equal(sanitizeFileName('..\\secret.pdf'), 'secret.pdf');
  });

  it('rejects an invalid file type', () => {
    assert.throws(() => assertAllowedVaultFile('payload.exe', 'application/octet-stream'), (error: unknown) => {
      return error instanceof AppError && error.status === 400;
    });
  });

  it('rejects an oversized file', () => {
    assert.throws(() => assertAllowedVaultFile('policy.pdf', 'application/pdf', MAX_VAULT_FILE_BYTES + 1), (error: unknown) => {
      return error instanceof AppError && error.status === 400;
    });
  });

  it('accepts a normal PDF', () => {
    assertAllowedVaultFile('policy.pdf', 'application/pdf', 1200);
  });
});
