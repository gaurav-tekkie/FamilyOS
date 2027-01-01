import { createHash } from 'node:crypto';
import { cpSync, existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const backup = process.env.BACKUP_DIR;
const destination = resolve(process.env.STORAGE_LOCAL_ROOT ?? 'data/uploads');
if (!backup) {
  console.error('Set BACKUP_DIR');
  process.exit(1);
}
if (destination.replace(/\\/g, '/').endsWith('/backend/data/uploads') && process.env.ALLOW_RESTORE_DEV_UPLOADS !== 'true') {
  console.error('Refusing to restore over the development upload folder');
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(join(backup, 'manifest.json'), 'utf8'));
cpSync(join(backup, 'uploads'), destination, { recursive: true });
for (const file of manifest.files) {
  const restored = join(destination, file.path);
  if (!existsSync(restored)) {
    console.error('A backed-up vault file is missing after restore');
    process.exit(1);
  }
  const hash = createHash('sha256').update(readFileSync(restored)).digest('hex');
  if (hash !== file.sha256) {
    console.error('A restored vault file failed its integrity check');
    process.exit(1);
  }
}
console.log(`Restored ${manifest.files.length} vault files`);
