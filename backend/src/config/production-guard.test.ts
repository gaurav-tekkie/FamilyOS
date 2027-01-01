import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { databaseUsesTls, productionGuardError, type ProductionGuardInput } from './production-guard.js';

const safe: ProductionGuardInput = {
  production: true,
  databaseUrl: 'postgresql://app:secret@db.example:5432/familyos_prod?sslmode=require',
  databaseName: 'familyos_prod',
  storageProvider: 's3',
  storageBucket: 'familyos-vault',
  storageRegion: 'auto',
  storageAccessKeyId: 'key',
  storageSecretAccessKey: 'secret',
  storageSse: 'AES256',
  storageEndpoint: 'https://storage.example.com',
  publicApiUrl: 'https://api.example.com',
  corsOrigin: 'https://app.example.com',
  trustProxy: 'true',
};

describe('production configuration guards', () => {
  it('allows a complete production configuration', () => {
    assert.equal(productionGuardError(safe), null);
    assert.equal(databaseUsesTls(safe.databaseUrl), true);
  });

  it('refuses development and test databases', () => {
    assert.match(productionGuardError({ ...safe, databaseName: 'familyos' }) ?? '', /development or test database/);
    assert.match(productionGuardError({ ...safe, databaseName: 'familyos_test' }) ?? '', /development or test database/);
    assert.match(productionGuardError({ ...safe, familyosTestDb: 'true' }) ?? '', /test database flag/);
  });

  it('refuses Legacy simulation and automatic release', () => {
    assert.match(productionGuardError({ ...safe, legacySimulation: 'true' }) ?? '', /Legacy simulation/);
    assert.match(productionGuardError({ ...safe, legacyReleaseAutomation: 'true' }) ?? '', /automatic Legacy release/);
  });

  it('refuses a database URL without TLS', () => {
    assert.equal(databaseUsesTls('postgresql://app:secret@db.example:5432/familyos_prod'), false);
    assert.match(productionGuardError({ ...safe, databaseUrl: 'postgresql://app:secret@db.example:5432/familyos_prod' }) ?? '', /TLS/);
  });

  it('refuses missing object storage or encryption settings', () => {
    assert.match(productionGuardError({ ...safe, storageProvider: 'local' }) ?? '', /object storage/);
    assert.match(productionGuardError({ ...safe, storageSse: '' }) ?? '', /encryption/);
    assert.match(productionGuardError({ ...safe, storageEndpoint: 'http://storage.example.com' }) ?? '', /HTTPS/);
  });

  it('refuses an insecure production API URL or CORS origin', () => {
    assert.match(productionGuardError({ ...safe, publicApiUrl: 'http://api.example.com' }) ?? '', /HTTPS/);
    assert.match(productionGuardError({ ...safe, corsOrigin: 'http://app.example.com' }) ?? '', /HTTPS/);
    assert.match(productionGuardError({ ...safe, trustProxy: 'false' }) ?? '', /reverse proxy/);
  });

  it('does not apply production guards outside production', () => {
    assert.equal(productionGuardError({ ...safe, production: false, databaseName: 'familyos', publicApiUrl: 'http://localhost:3000' }), null);
  });
});
