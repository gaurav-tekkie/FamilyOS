import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { withRequiredDatabaseTls } from './database-url.js';
import { databaseUsesTls, productionGuardError, type ProductionGuardInput } from './production-guard.js';

describe('production database TLS URL', () => {
  it('adds sslmode=require when a hosted URL omits it', () => {
    const normalized = withRequiredDatabaseTls('postgresql://app:secret@db.example:5432/familyos_beta', true);
    assert.equal(normalized.includes('sslmode=require'), true);
    assert.equal(databaseUsesTls(normalized), true);
  });

  it('keeps an existing TLS mode and leaves non-production URLs unchanged', () => {
    assert.equal(
      withRequiredDatabaseTls('postgresql://app:secret@db.example:5432/familyos_beta?sslmode=verify-full', true),
      'postgresql://app:secret@db.example:5432/familyos_beta?sslmode=verify-full',
    );
    assert.equal(
      withRequiredDatabaseTls('postgresql://app:secret@localhost:5432/familyos', false),
      'postgresql://app:secret@localhost:5432/familyos',
    );
  });

  it('still refuses an explicit insecure sslmode', () => {
    const unsafe: ProductionGuardInput = {
      production: true,
      databaseUrl: withRequiredDatabaseTls('postgresql://app:secret@db.example:5432/familyos_beta?sslmode=disable', true),
      databaseName: 'familyos_beta',
      storageProvider: 's3',
      storageBucket: 'familyos-vault',
      storageRegion: 'auto',
      storageAccessKeyId: 'key',
      storageSecretAccessKey: 'secret',
      storageSse: 'AES256',
      publicApiUrl: 'https://api.example.com',
      corsOrigin: 'https://app.example.com',
      trustProxy: 'true',
    };
    assert.match(productionGuardError(unsafe) ?? '', /TLS/);
  });
});
