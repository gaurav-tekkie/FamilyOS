import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../../config/prisma.js';
import { objectStore } from '../documents/object-storage.js';
import { isTrustedMemberPhoto, isTrustedUserPhoto } from './photo.storage.js';

export type PhotoMigrationSummary = {
  dryRun: boolean;
  users: number;
  members: number;
  copied: number;
  skipped: number;
  failed: number;
};

function localPath(storageUrl: string): string {
  const root = process.env.STORAGE_LOCAL_ROOT?.trim()
    ? path.resolve(process.env.STORAGE_LOCAL_ROOT)
    : path.resolve(process.cwd(), 'data', 'uploads');
  return path.resolve(root, storageUrl.slice('local:'.length));
}

function objectKeyFor(kind: 'user' | 'member', ownerId: string, storageUrl: string): string {
  const extension = storageUrl.split('.').pop()?.toLowerCase() || 'jpg';
  const safeExt = ['jpg', 'jpeg', 'png', 'webp'].includes(extension) ? extension : 'jpg';
  return kind === 'user'
    ? `profile-photos/${ownerId}/${ownerId}.${safeExt}`
    : `profile-photos/members/${ownerId}/${ownerId}.${safeExt}`;
}

export async function migrateLocalPhotos(apply: boolean): Promise<PhotoMigrationSummary> {
  const users = await prisma.user.findMany({
    where: { photoUrl: { startsWith: 'local:' } },
    select: { id: true, photoUrl: true },
  });
  const members = await prisma.familyMember.findMany({
    where: { photoUrl: { startsWith: 'local:' } },
    select: { id: true, photoUrl: true },
  });
  const summary: PhotoMigrationSummary = {
    dryRun: !apply,
    users: users.length,
    members: members.length,
    copied: 0,
    skipped: 0,
    failed: 0,
  };
  if (!apply) return summary;

  for (const user of users) {
    if (!user.photoUrl || !isTrustedUserPhoto(user.id, user.photoUrl)) {
      summary.skipped += 1;
      continue;
    }
    const ok = await copyOne('user', user.id, user.photoUrl, async (next) => {
      await prisma.user.update({ where: { id: user.id }, data: { photoUrl: next } });
    });
    if (ok) summary.copied += 1;
    else summary.failed += 1;
  }
  for (const member of members) {
    if (!member.photoUrl || !isTrustedMemberPhoto(member.id, member.photoUrl)) {
      summary.skipped += 1;
      continue;
    }
    const ok = await copyOne('member', member.id, member.photoUrl, async (next) => {
      await prisma.familyMember.update({ where: { id: member.id }, data: { photoUrl: next } });
    });
    if (ok) summary.copied += 1;
    else summary.failed += 1;
  }
  return summary;
}

async function copyOne(
  kind: 'user' | 'member',
  ownerId: string,
  storageUrl: string,
  commit: (next: string) => Promise<void>,
): Promise<boolean> {
  try {
    const bytes = await readFile(localPath(storageUrl));
    const digest = createHash('sha256').update(bytes).digest('hex');
    const key = objectKeyFor(kind, ownerId, storageUrl);
    await objectStore().put(key, bytes, 'application/octet-stream');
    const stored = await objectStore().get(key);
    if (createHash('sha256').update(stored).digest('hex') !== digest) {
      await objectStore().delete(key).catch(() => undefined);
      return false;
    }
    await commit(`object:${key}`);
    return true;
  } catch {
    return false;
  }
}
