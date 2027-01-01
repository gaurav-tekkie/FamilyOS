import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const root = resolve(process.env.STORAGE_LOCAL_ROOT ?? 'data/uploads');
const users = await prisma.user.findMany({ select: { photoUrl: true } });
const members = await prisma.familyMember.findMany({ select: { photoUrl: true } });
const known = new Set(
  [...users, ...members]
    .map((row) => row.photoUrl)
    .filter((value) => value?.startsWith('local:'))
    .map((value) => value.slice('local:'.length).replace(/\\/g, '/')),
);

let orphans = 0;
function walk(folder) {
  if (!existsSync(folder)) return;
  for (const entry of readdirSync(folder)) {
    const full = join(folder, entry);
    if (statSync(full).isDirectory()) walk(full);
    else {
      const key = relative(root, full).replace(/\\/g, '/');
      if ((key.startsWith('users/') || key.startsWith('members/') || key.startsWith('profile-photos/') || key.startsWith('cards/')) && !known.has(key) && !key.startsWith('cards/')) {
        orphans += 1;
      }
    }
  }
}
walk(root);

const missing = [...users, ...members].filter((row) => {
  if (!row.photoUrl?.startsWith('local:')) return false;
  return !existsSync(join(root, row.photoUrl.slice('local:'.length)));
}).length;

console.log(`Local photo files without a profile record: ${orphans}`);
console.log(`Profile records whose local photo is missing: ${missing}`);
await prisma.$disconnect();
