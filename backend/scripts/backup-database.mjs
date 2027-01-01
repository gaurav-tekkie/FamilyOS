import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const databaseUrl = process.env.DATABASE_URL;
const output = process.env.BACKUP_FILE;
if (!databaseUrl || !output) {
  console.error('Set DATABASE_URL and BACKUP_FILE');
  process.exit(1);
}

const target = resolve(output);
mkdirSync(resolve(target, '..'), { recursive: true });
const dump = process.env.PG_DUMP ?? (process.platform === 'win32' ? 'C:\\Program Files\\PostgreSQL\\18\\bin\\pg_dump.exe' : 'pg_dump');
const result = spawnSync(dump, ['--format=custom', '--no-owner', '--file', target, databaseUrl], { stdio: 'inherit' });
process.exit(result.status ?? 1);
