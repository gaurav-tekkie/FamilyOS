import { spawnSync } from 'node:child_process';

const databaseUrl = process.env.DATABASE_URL;
const backup = process.env.BACKUP_FILE;
if (!databaseUrl || !backup) {
  console.error('Set DATABASE_URL and BACKUP_FILE');
  process.exit(1);
}

const name = new URL(databaseUrl).pathname.replace(/^\//, '');
if (name === 'familyos' || name === 'familyos_test') {
  console.error('Refusing to restore over familyos or familyos_test');
  process.exit(1);
}

const restore = process.env.PG_RESTORE ?? (process.platform === 'win32' ? 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_restore.exe' : 'pg_restore');
const result = spawnSync(restore, ['--clean', '--if-exists', '--no-owner', '--dbname', databaseUrl, backup], { stdio: 'inherit' });
process.exit(result.status ?? 1);
