import { spawn, spawnSync } from 'node:child_process';
import pg from 'pg';

const sourceUrl = process.env.DATABASE_URL;
if (!sourceUrl) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const databaseName = 'familyos_migrate_check';
const adminUrl = new URL(sourceUrl);
adminUrl.pathname = '/postgres';
const checkUrl = new URL(sourceUrl);
checkUrl.pathname = `/${databaseName}`;

const admin = new pg.Client({ connectionString: adminUrl.toString() });
await admin.connect();
await admin.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()', [databaseName]);
await admin.query(`DROP DATABASE IF EXISTS ${databaseName}`);
await admin.query(`CREATE DATABASE ${databaseName}`);
await admin.end();

const migrate = spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['prisma', 'migrate', 'deploy'], {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: checkUrl.toString() },
  shell: process.platform === 'win32',
});
if (migrate.status !== 0) {
  throw new Error('migrate deploy failed');
}

const db = new pg.Client({ connectionString: checkUrl.toString() });
await db.connect();
const tables = await db.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('users', 'families', 'documents', 'family_memberships', '_prisma_migrations')`);
const indexes = await db.query(`SELECT indexname FROM pg_indexes WHERE schemaname = 'public' AND indexname IN ('uq_family_memberships_one_owner')`);
const users = await db.query('SELECT COUNT(*)::int AS count FROM users');
await db.end();
if (tables.rowCount !== 5 || indexes.rowCount !== 1 || users.rows[0].count !== 0) {
  throw new Error('Disposable database is missing required tables, indexes, or is not empty');
}

const child = spawn(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
  env: {
    ...process.env,
    DATABASE_URL: checkUrl.toString(),
    PORT: '3010',
    NODE_ENV: 'development',
    FAMILYOS_TEST_DB: '',
    LEGACY_SIMULATION: '',
    LEGACY_RELEASE_AUTOMATION: '',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let started = false;
const timer = setTimeout(() => {
  if (!started) {
    child.kill();
    throw new Error('Disposable API did not start');
  }
}, 20000);

await new Promise((resolve, reject) => {
  child.stdout.on('data', (chunk) => {
    if (String(chunk).includes('listening')) {
      started = true;
      resolve();
    }
  });
  child.stderr.on('data', (chunk) => {
    const text = String(chunk);
    if (text.includes('Refusing') || text.includes('failed')) reject(new Error(text));
  });
  child.on('exit', (code) => {
    if (!started) reject(new Error(`Disposable API exited with ${code}`));
  });
});
clearTimeout(timer);

const health = await fetch('http://127.0.0.1:3010/health');
const body = await health.json();
child.kill();
if (health.status !== 200 || body.ok !== true) {
  throw new Error('Health check failed');
}

const production = spawnSync(process.execPath, ['--import', 'tsx', 'src/server.ts'], {
  env: {
    ...process.env,
    NODE_ENV: 'production',
    PORT: '3011',
    DATABASE_URL: sourceUrl,
    PUBLIC_API_URL: 'http://localhost:3000',
    CORS_ORIGIN: 'http://localhost:8081',
    TRUST_PROXY: 'false',
    STORAGE_PROVIDER: 'local',
  },
  encoding: 'utf8',
});
if (production.status === 0 || !`${production.stderr}${production.stdout}`.includes('Refusing to start')) {
  throw new Error('Production startup did not refuse an unsafe configuration');
}

const cleanup = new pg.Client({ connectionString: adminUrl.toString() });
await cleanup.connect();
await cleanup.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()', [databaseName]);
await cleanup.query(`DROP DATABASE IF EXISTS ${databaseName}`);
await cleanup.end();
console.log('Disposable migration, startup, and production refusal checks passed');
