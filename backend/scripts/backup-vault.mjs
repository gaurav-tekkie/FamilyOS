import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const source = resolve(process.env.STORAGE_LOCAL_ROOT ?? 'data/uploads');
const destination = process.env.BACKUP_DIR;
if (!destination) {
  console.error('Set BACKUP_DIR');
  process.exit(1);
}
if (!existsSync(source)) {
  console.error('Vault upload folder was not found');
  process.exit(1);
}

const target = resolve(destination);
mkdirSync(target, { recursive: true });
cpSync(source, join(target, 'uploads'), { recursive: true });

const files = [];
function walk(folder) {
  for (const entry of readdirSync(folder)) {
    const full = join(folder, entry);
    if (statSync(full).isDirectory()) walk(full);
    else {
      const hash = createHash('sha256').update(readFileSync(full)).digest('hex');
      files.push({ path: relative(source, full).replace(/\\/g, '/'), sha256: hash });
    }
  }
}
walk(source);
writeFileSync(join(target, 'manifest.json'), JSON.stringify({ createdAt: new Date().toISOString(), files }, null, 2));
console.log(`Backed up ${files.length} vault files`);
