import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const root = resolve(process.env.STORAGE_LOCAL_ROOT ?? 'data/uploads');
const documents = await prisma.document.findMany({
  select: { id: true, storageUrl: true },
});
const known = new Set(
  documents
    .filter((document) => document.storageUrl.startsWith('local:'))
    .map((document) => document.storageUrl.slice('local:'.length).replace(/\\/g, '/')),
);

const orphans = [];
function walk(folder) {
  if (!existsSync(folder)) return;
  for (const entry of readdirSync(folder)) {
    const full = join(folder, entry);
    if (statSync(full).isDirectory()) walk(full);
    else {
      const key = relative(root, full).replace(/\\/g, '/');
      if (!known.has(key)) orphans.push(key);
    }
  }
}
walk(root);

const missing = documents.filter((document) => {
  if (!document.storageUrl.startsWith('local:')) return false;
  const key = document.storageUrl.slice('local:'.length).replace(/\\/g, '/');
  return !existsSync(join(root, key));
});

console.log(`Local files without a document record: ${orphans.length}`);
console.log(`Document records whose local file is missing: ${missing.length}`);
await prisma.$disconnect();
