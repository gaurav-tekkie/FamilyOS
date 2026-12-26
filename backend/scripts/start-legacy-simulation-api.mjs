import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import pg from 'pg';

function readEnvFile(path) {
  const values = {};
  for (const line of readFileSync(path, 'utf8').split(/\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

const fileEnv = readEnvFile(resolve(process.cwd(), '.env'));
const sourceUrl = process.env.DATABASE_URL && process.env.DATABASE_URL.includes('familyos_test')
  ? process.env.DATABASE_URL
  : fileEnv.DATABASE_URL;
if (!sourceUrl) {
  console.error('DATABASE_URL missing');
  process.exit(1);
}

const testUrl = new URL(sourceUrl);
testUrl.pathname = '/familyos_test';

const client = new pg.Client({ connectionString: testUrl.toString() });
await client.connect();
const result = await client.query('select current_database() as name');
await client.end();
const databaseName = result.rows[0]?.name;
if (databaseName !== 'familyos_test') {
  console.error(`Refusing to start test API: connected database is ${databaseName || 'unknown'}`);
  process.exit(1);
}

const childEnv = {
  ...fileEnv,
  ...process.env,
  DATABASE_URL: testUrl.toString(),
  PORT: '3001',
  FAMILYOS_TEST_DB: '1',
  LEGACY_SIMULATION: 'true',
};
delete childEnv.LEGACY_RELEASE_AUTOMATION;

console.log('Starting Legacy simulation API on port 3001');
console.log(`Connected database: ${databaseName}`);

const tsxCli = resolve(process.cwd(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
const child = spawn(process.execPath, [tsxCli, 'src/server.ts'], {
  stdio: 'inherit',
  env: childEnv,
});

child.on('exit', (code) => {
  process.exit(code ?? 1);
});
