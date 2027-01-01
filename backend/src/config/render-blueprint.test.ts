import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

const blueprint = readFileSync(resolve(process.cwd(), '..', 'render.yaml'), 'utf8');

describe('Render Blueprint', () => {
  it('defines the backend web service without creating a database', () => {
    assert.match(blueprint, /name: familyos-beta-api/);
    assert.match(blueprint, /rootDir: backend/);
    assert.match(blueprint, /healthCheckPath: \/health/);
    assert.match(blueprint, /autoDeployTrigger: "off"/);
    assert.match(blueprint, /preDeployCommand: npx prisma migrate deploy/);
    assert.match(blueprint, /startCommand: npm start/);
    assert.equal(blueprint.includes('\ndatabases:'), false);
  });

  it('keeps secrets out of the Blueprint', () => {
    assert.match(blueprint, /key: DATABASE_URL\n\s+sync: false/);
    assert.match(blueprint, /key: JWT_SECRET\n\s+generateValue: true/);
    assert.equal(/postgres(?:ql)?:\/\//.test(blueprint), false);
    assert.equal(blueprint.includes('LEGACY_RELEASE_AUTOMATION'), false);
    assert.equal(blueprint.includes('familyos_test'), false);
  });
});
