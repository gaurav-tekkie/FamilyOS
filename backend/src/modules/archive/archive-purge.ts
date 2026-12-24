import { unlink } from 'node:fs/promises';
import path from 'node:path';

import { prisma } from '../../config/prisma.js';
import { assetRepository } from '../assets/assets.repository.js';
import { documentRepository } from '../documents/documents.repository.js';
import { memberRepository } from '../family-members/member.repository.js';

const ARCHIVE_DAYS = 15;
const uploadRoot = path.resolve(process.cwd(), 'data', 'uploads');

export function archiveCutoff(now = new Date()): Date {
  return new Date(now.getTime() - ARCHIVE_DAYS * 24 * 60 * 60 * 1000);
}

export async function purgeExpiredArchives(now = new Date()): Promise<void> {
  const cutoff = archiveCutoff(now);
  const expired = { isDeleted: true, archivedAt: { lte: cutoff } };

  const assets = await prisma.financialAsset.findMany({
    where: expired,
    select: { id: true },
  });
  for (const asset of assets) {
    const storedFiles = await documentRepository.storageUrlsForAsset(asset.id);
    try {
      await assetRepository.destroy(asset.id);
      await removeStoredFiles(storedFiles);
    } catch (error) {
      console.error(`Archive purge skipped an asset: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  const documents = await prisma.document.findMany({
    where: expired,
    select: { id: true, storageUrl: true, assetId: true },
  });
  for (const document of documents) {
    try {
      await removeStoredFiles([document.storageUrl]);
      await documentRepository.destroy(document.id);
    } catch (error) {
      console.error(`Archive purge skipped a document: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  const contacts = await prisma.emergencyContact.findMany({
    where: expired,
    select: { id: true },
  });
  for (const contact of contacts) {
    try {
      await prisma.emergencyContact.delete({ where: { id: contact.id } });
    } catch (error) {
      console.error(`Archive purge skipped a contact: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }

  await prisma.familyInstruction.deleteMany({ where: expired });
  await prisma.confidentialInstruction.deleteMany({ where: expired });
  await prisma.readinessFinding.deleteMany({ where: expired });

  const members = await prisma.familyMember.findMany({
    where: expired,
    select: { id: true },
  });
  for (const member of members) {
    try {
      await memberRepository.destroy(member.id);
    } catch (error) {
      console.error(`Archive purge skipped a member: ${error instanceof Error ? error.message : 'unknown error'}`);
    }
  }
}

async function removeStoredFiles(storageUrls: string[]): Promise<void> {
  await Promise.all(storageUrls.map(async (storageUrl) => {
    if (!storageUrl.startsWith('local:')) return;
    const full = path.resolve(uploadRoot, storageUrl.slice('local:'.length));
    const fromRoot = path.relative(uploadRoot, full);
    if (fromRoot.startsWith('..') || path.isAbsolute(fromRoot)) return;
    await unlink(full).catch(() => undefined);
  }));
}
