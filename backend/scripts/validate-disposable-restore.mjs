import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';

const sourceUrl = process.env.DATABASE_URL;
if (!sourceUrl) {
  console.error('DATABASE_URL is required');
  process.exit(1);
}

const adminUrl = new URL(sourceUrl);
adminUrl.pathname = '/postgres';
const sourceName = 'familyos_restore_src';
const targetName = 'familyos_restore_dst';
if ([sourceName, targetName].includes(new URL(sourceUrl).pathname.replace(/^\//, ''))) {
  console.error('Refusing to reuse the current database name');
  process.exit(1);
}

const admin = new pg.Client({ connectionString: adminUrl.toString() });
await admin.connect();
for (const name of [sourceName, targetName]) {
  await admin.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`, [name]);
  await admin.query(`DROP DATABASE IF EXISTS ${name}`);
  await admin.query(`CREATE DATABASE ${name}`);
}
await admin.end();

function urlFor(name) {
  const url = new URL(sourceUrl);
  url.pathname = `/${name}`;
  return url.toString();
}

function run(command, args, env) {
  const windowsNpx = process.platform === 'win32' && command === 'npx';
  const result = spawnSync(windowsNpx ? 'npx.cmd' : command, args, {
    stdio: 'inherit',
    env: { ...process.env, ...env },
    shell: windowsNpx,
  });
  if (result.status !== 0) {
    throw new Error(`${command} failed`);
  }
}

const migrateUrl = urlFor(sourceName);
run('npx', ['prisma', 'migrate', 'deploy'], { DATABASE_URL: migrateUrl });
run('npx', ['prisma', 'migrate', 'status'], { DATABASE_URL: migrateUrl });

const backupDir = mkdtempSync(join(tmpdir(), 'familyos-restore-'));
const dumpFile = join(backupDir, 'familyos.dump');
const pgDump = process.env.PG_DUMP ?? (process.platform === 'win32' ? 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe' : 'pg_dump');
const pgRestore = process.env.PG_RESTORE ?? (process.platform === 'win32' ? 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_restore.exe' : 'pg_restore');
run(pgDump, ['--format=custom', '--no-owner', '--file', dumpFile, migrateUrl], {});
run(pgRestore, ['--no-owner', '--dbname', urlFor(targetName), dumpFile], {});

const restored = new pg.Client({ connectionString: urlFor(targetName) });
await restored.connect();
const migrations = await restored.query('SELECT COUNT(*)::int AS count FROM "_prisma_migrations"');
const tables = await restored.query(`SELECT COUNT(*)::int AS count FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('users', 'documents', 'families')`);
const users = await restored.query('SELECT COUNT(*)::int AS count FROM users');
await restored.end();
if (migrations.rows[0].count < 23 || tables.rows[0].count !== 3 || users.rows[0].count !== 0) {
  throw new Error('Restored database did not match the expected empty migrated schema');
}

const vaultRoot = join(backupDir, 'uploads');
const vaultBackup = join(backupDir, 'vault-backup');
const restoredVault = join(backupDir, 'uploads-restored');
mkdirSync(vaultRoot, { recursive: true });
writeFileSync(join(vaultRoot, 'sample.pdf'), 'restored-vault-file');
run(process.execPath, ['scripts/backup-vault.mjs'], { STORAGE_LOCAL_ROOT: vaultRoot, BACKUP_DIR: vaultBackup });
rmSync(join(vaultRoot, 'sample.pdf'));
run(process.execPath, ['scripts/restore-vault.mjs'], { BACKUP_DIR: vaultBackup, STORAGE_LOCAL_ROOT: restoredVault });
if (readFileSync(join(restoredVault, 'sample.pdf'), 'utf8') !== 'restored-vault-file') {
  throw new Error('Vault file restore failed its integrity check');
}

const cleanup = new pg.Client({ connectionString: adminUrl.toString() });
await cleanup.connect();
for (const name of [sourceName, targetName]) {
  await cleanup.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`, [name]);
  await cleanup.query(`DROP DATABASE IF EXISTS ${name}`);
}
await cleanup.end();
rmSync(backupDir, { recursive: true, force: true });
console.log('Disposable database and vault restore checks passed');
