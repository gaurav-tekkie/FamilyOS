import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const appConfig = require(resolve(dirname(fileURLToPath(import.meta.url)), '../../../app.config.js')) as (input: { config: Record<string, unknown> }) => {
  android?: { usesCleartextTraffic?: boolean };
  ios?: { bundleIdentifier?: string };
};

describe('production app configuration', () => {
  it('rejects an insecure production API URL', () => {
    const previousEnv = process.env.EXPO_PUBLIC_APP_ENV;
    const previousUrl = process.env.EXPO_PUBLIC_API_URL;
    process.env.EXPO_PUBLIC_APP_ENV = 'production';
    process.env.EXPO_PUBLIC_API_URL = 'http://api.example.com/api/v1';
    assert.throws(() => appConfig({ config: { ios: {}, android: {} } }), /HTTPS/);
    process.env.EXPO_PUBLIC_APP_ENV = previousEnv;
    process.env.EXPO_PUBLIC_API_URL = previousUrl;
  });

  it('disables cleartext traffic for a production HTTPS build', () => {
    const previousEnv = process.env.EXPO_PUBLIC_APP_ENV;
    const previousUrl = process.env.EXPO_PUBLIC_API_URL;
    process.env.EXPO_PUBLIC_APP_ENV = 'production';
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.com/api/v1';
    const config = appConfig({ config: { ios: {}, android: {} } });
    process.env.EXPO_PUBLIC_APP_ENV = previousEnv;
    process.env.EXPO_PUBLIC_API_URL = previousUrl;
    assert.equal(config.android?.usesCleartextTraffic, false);
    assert.equal(config.ios?.bundleIdentifier, 'com.familyos.app');
  });
});
