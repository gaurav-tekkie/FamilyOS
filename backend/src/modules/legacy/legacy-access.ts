import type { LegacySubjectType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

export type LegacyGrantSets = {
  documents: Set<string>;
  assets: Set<string>;
  notes: Set<string>;
};

const empty = (): LegacyGrantSets => ({ documents: new Set(), assets: new Set(), notes: new Set() });

/** Active read grants for one person. A grant survives only while that person is still an active member of the same household. */
export async function activeLegacyGrants(userId: string, familyId: string): Promise<LegacyGrantSets> {
  const grants = await prisma.legacyReleaseGrant.findMany({
    where: {
      familyId,
      recipientUserId: userId,
      revokedAt: null,
      recipient: { familyId, userId, isDeleted: false },
    },
    select: { subjectType: true, subjectId: true },
  });
  const sets = empty();
  for (const grant of grants) addGrant(sets, grant.subjectType, grant.subjectId);
  return sets;
}

export async function hasActiveNoteGrant(userId: string, familyId: string, instructionId: string): Promise<boolean> {
  const grant = await prisma.legacyReleaseGrant.findFirst({
    where: {
      familyId,
      subjectType: 'CONFIDENTIAL',
      subjectId: instructionId,
      recipientUserId: userId,
      revokedAt: null,
      recipient: { familyId, userId, isDeleted: false },
    },
    select: { id: true },
  });
  return grant != null;
}

function addGrant(sets: LegacyGrantSets, subjectType: LegacySubjectType, subjectId: string): void {
  if (subjectType === 'DOCUMENT') sets.documents.add(subjectId);
  else if (subjectType === 'ASSET') sets.assets.add(subjectId);
  else sets.notes.add(subjectId);
}
