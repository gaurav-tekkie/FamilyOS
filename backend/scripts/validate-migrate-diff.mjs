import { spawnSync } from 'node:child_process';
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
if (migrate.status !== 0) throw new Error('migrate deploy failed');

const diff = spawnSync(process.platform === 'win32' ? 'npx.cmd' : 'npx', ['prisma', 'migrate', 'diff', '--from-url', checkUrl.toString(), '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], {
  encoding: 'utf8',
  env: process.env,
  shell: process.platform === 'win32',
});
process.stdout.write(diff.stdout || '');
process.stderr.write(diff.stderr || '');

const cleanup = new pg.Client({ connectionString: adminUrl.toString() });
await cleanup.connect();
await cleanup.query('SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()', [databaseName]);
await cleanup.query(`DROP DATABASE IF EXISTS ${databaseName}`);
await cleanup.end();
