import type { PrismaClient } from '@prisma/client';

const notDeleted = { OR: [{ isDeleted: false }, { isDeleted: null }] };

export async function loadFamilySnapshot(db: PrismaClient, familyId: string) {
  const [assets, members, documents, instructions, contacts, archivedContacts, confidential, legacy, nominees] = await Promise.all([
    db.financialAsset.findMany({
      where: { familyId, ...notDeleted },
      select: {
        id: true,
        assetType: true,
        assetName: true,
        institutionName: true,
        notes: true,
        policyNumber: true,
        helpline: true,
        renewalDate: true,
        familyAccessible: true,
        visibility: true,
        ownerMemberId: true,
        createdByUserId: true,
      },
      take: 80,
      orderBy: { updatedAt: 'desc' },
    }),
    db.familyMember.findMany({
      where: { familyId, isDeleted: false },
      select: {
        id: true,
        userId: true,
        fullName: true,
        nickname: true,
        mobile: true,
        email: true,
        relationship: true,
        dateOfBirth: true,
        isGuardian: true,
        isEmergencyContact: true,
        isExecutor: true,
        emergencyOptOut: true,
        isDeleted: true,
      },
      take: 80,
      orderBy: { fullName: 'asc' },
    }),
    db.document.findMany({
      where: { familyId, ...notDeleted },
      select: {
        id: true,
        fileName: true,
        originalFileName: true,
        documentType: true,
        assetId: true,
        isSharedWithFamily: true,
        visibility: true,
        uploadedById: true,
        createdByUserId: true,
        ownerMemberId: true,
      },
      take: 80,
      orderBy: { uploadedAt: 'desc' },
    }),
    db.familyInstruction.findMany({
      where: {
        familyId,
        AND: [notDeleted, { OR: [{ isActive: true }, { isActive: null }] }],
      },
      select: {
        id: true,
        category: true,
        title: true,
        instructionText: true,
      },
      take: 40,
      orderBy: { updatedAt: 'desc' },
    }),
    db.emergencyContact.findMany({
      where: { familyId, ...notDeleted },
      select: {
        id: true,
        familyMemberId: true,
        contactName: true,
        phone: true,
        email: true,
        contactType: true,
        address: true,
        priorityOrder: true,
        isDeleted: true,
      },
      take: 40,
      orderBy: { priorityOrder: 'asc' },
    }),
    db.emergencyContact.findMany({
      where: { familyId, isDeleted: true, familyMemberId: { not: null } },
      select: { familyMemberId: true },
    }),
    db.confidentialInstruction.findMany({
      where: { familyId, isDeleted: false },
      select: { id: true, instructionTitle: true, instructionText: true, createdByUserId: true },
      take: 40,
      orderBy: { updatedAt: 'desc' },
    }),
    db.legacyReleaseRule.findFirst({
      where: { familyId },
      select: { id: true, status: true },
    }),
    db.assetNominee.findMany({
      where: { asset: { familyId, ...notDeleted } },
      select: { id: true, assetId: true, nomineeName: true, nomineeMemberId: true },
      take: 80,
    }),
  ]);
  return {
    assets,
    members,
    documents,
    instructions,
    contacts,
    archivedMemberIds: archivedContacts.map((contact) => contact.familyMemberId).filter((id): id is string => Boolean(id)),
    confidential,
    legacy,
    nominees,
  };
}

export type FamilySnapshot = Awaited<ReturnType<typeof loadFamilySnapshot>>;
