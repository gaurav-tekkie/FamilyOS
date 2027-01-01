import type { FinancialAsset, ReadinessAssessment, PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const active = { OR: [{ isDeleted: false }, { isDeleted: null }] };
const liveParent = { OR: [{ assetId: null }, { asset: active }] };

export class DashboardRepository {
  constructor(private readonly db: PrismaClient) {}

  memberCount(familyId: string): Promise<number> {
    return this.db.familyMember.count({ where: { familyId, isDeleted: false } });
  }

  documentCount(familyId: string): Promise<number> {
    const storedFile = {
      OR: [
        { AND: [{ storageUrl: { startsWith: 'local:' } }, { fileSizeBytes: { gt: 0 } }] },
        { AND: [{ storageUrl: { startsWith: 'object:' } }, { fileSizeBytes: { gt: 0 } }] },
        { storageUrl: { startsWith: 'http://' } },
        { storageUrl: { startsWith: 'https://' } },
      ],
    };
    return this.db.document.count({
      where: {
        familyId,
        AND: [active, liveParent, storedFile, { NOT: { fileName: '' } }],
      },
    });
  }

  unreadCount(familyId: string, userId: string): Promise<number> {
    return this.db.notification.count({
      where: { familyId, userId, isRead: false, ...active },
    });
  }

  assessment(familyId: string): Promise<ReadinessAssessment | null> {
    return this.db.readinessAssessment.findUnique({ where: { familyId } });
  }

  openActionCount(familyId: string): Promise<number> {
    return this.db.readinessFinding.count({
      where: {
        familyId,
        status: 'OPEN',
        NOT: { isActionRequired: false },
        ...active,
      },
    });
  }

  openActionFindings(familyId: string) {
    return this.db.readinessFinding.findMany({
      where: {
        familyId,
        status: 'OPEN',
        NOT: { isActionRequired: false },
        ...active,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  upcomingAssets(familyId: string, until: Date): Promise<FinancialAsset[]> {
    return this.db.financialAsset.findMany({
      where: {
        familyId,
        ...active,
        OR: [{ renewalDate: { lte: until } }, { maturityDate: { lte: until } }],
      },
      orderBy: { renewalDate: 'asc' },
      take: 8,
    });
  }

  vaultAssetsByIds(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.db.financialAsset.findMany({
      where: { id: { in: ids }, ...active },
      select: {
        id: true,
        assetName: true,
        assetType: true,
        estimatedValue: true,
        documentAvailable: true,
        familyAccessible: true,
        visibility: true,
        ownerMemberId: true,
        createdByUserId: true,
        assetStatus: true,
        renewalDate: true,
        maturityDate: true,
      },
    });
  }

  vaultAssets(familyId: string) {
    return this.db.financialAsset.findMany({
      where: { familyId, ...active },
      select: {
        id: true,
        assetName: true,
        assetType: true,
        estimatedValue: true,
        documentAvailable: true,
        familyAccessible: true,
        visibility: true,
        ownerMemberId: true,
        createdByUserId: true,
        assetStatus: true,
        renewalDate: true,
        maturityDate: true,
      },
    });
  }

  legacyRule(familyId: string, ownerUserId: string) {
    return this.db.legacyReleaseRule.findUnique({
      where: { familyId_ownerUserId: { familyId, ownerUserId } },
      select: { status: true, updatedAt: true },
    });
  }

  nomineeCount(familyId: string): Promise<number> {
    return this.db.assetNominee.count({
      where: { asset: { familyId, ...active } },
    });
  }

  beneficiaries(familyId: string) {
    return this.db.assetNominee.findMany({
      where: { asset: { familyId, ...active } },
      select: {
        id: true,
        nomineeName: true,
        relationship: true,
        percentageShare: true,
        asset: { select: { assetName: true } },
        nominee: { select: { fullName: true, relationship: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  executors(familyId: string) {
    return this.db.familyMember.findMany({
      where: { familyId, isDeleted: false, isExecutor: true },
      select: { id: true, fullName: true, relationship: true, isVerified: true },
      orderBy: { fullName: 'asc' },
    });
  }

  executorCount(familyId: string): Promise<number> {
    return this.db.familyMember.count({
      where: { familyId, isDeleted: false, isExecutor: true },
    });
  }

  vaultDocumentsByIds(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.db.document.findMany({
      where: { id: { in: ids }, ...active },
      select: { id: true, assetId: true, documentType: true, expiryDate: true, storageUrl: true, isSharedWithFamily: true, visibility: true, uploadedById: true, createdByUserId: true, ownerMemberId: true },
    });
  }

  homeDocumentsByIds(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return this.db.document.findMany({
      where: { id: { in: ids }, ...active },
      select: {
        id: true,
        fileName: true,
        documentType: true,
        expiryDate: true,
        assetId: true,
        storageUrl: true,
        uploadedAt: true,
        isSharedWithFamily: true,
        visibility: true,
        uploadedById: true,
        createdByUserId: true,
        ownerMemberId: true,
      },
    });
  }

  vaultDocuments(familyId: string) {
    return this.db.document.findMany({
      where: { familyId, AND: [active, liveParent] },
      select: { id: true, assetId: true, documentType: true, expiryDate: true, storageUrl: true, isSharedWithFamily: true, visibility: true, uploadedById: true, createdByUserId: true, ownerMemberId: true },
    });
  }

  vaultMembers(familyId: string) {
    return this.db.familyMember.findMany({
      where: { familyId, isDeleted: false },
      select: { id: true, userId: true, user: { select: { isDeleted: true } } },
    });
  }

  vaultAssetShares(familyId: string) {
    return this.db.assetShare.findMany({
      where: { asset: { familyId } },
      select: { assetId: true, sharedWithUserId: true },
    });
  }

  vaultDocumentShares(familyId: string) {
    return this.db.documentShare.findMany({
      where: { document: { familyId } },
      select: { documentId: true, sharedWithUserId: true },
    });
  }

  homeDocuments(familyId: string) {
    return this.db.document.findMany({
      where: { familyId, AND: [active, liveParent] },
      select: {
        id: true,
        fileName: true,
        documentType: true,
        expiryDate: true,
        assetId: true,
        storageUrl: true,
        uploadedAt: true,
        isSharedWithFamily: true,
        visibility: true,
        uploadedById: true,
        createdByUserId: true,
        ownerMemberId: true,
      },
    });
  }

  async emergencyContactCount(familyId: string): Promise<number> {
    const [contacts, members] = await Promise.all([
      this.db.emergencyContact.findMany({
        where: { familyId },
        select: { contactName: true, phone: true, email: true, familyMemberId: true, isDeleted: true },
      }),
      this.db.familyMember.findMany({
        where: { familyId, isDeleted: false },
        select: {
          id: true,
          fullName: true,
          mobile: true,
          email: true,
          relationship: true,
          isGuardian: true,
          isEmergencyContact: true,
          emergencyOptOut: true,
        },
      }),
    ]);
    const activeMembers = new Map(members.map((member) => [member.id, member]));
    const archivedMemberIds = new Set(contacts.filter((contact) => contact.isDeleted && contact.familyMemberId).map((contact) => contact.familyMemberId as string));
    const coveredIds = new Set<string>();
    const coveredNames = new Set<string>();
    let count = 0;
    for (const contact of contacts) {
      if (contact.isDeleted || !canReach(contact.phone, contact.email)) continue;
      if (contact.familyMemberId && !activeMembers.has(contact.familyMemberId)) continue;
      if (contact.familyMemberId && activeMembers.get(contact.familyMemberId)?.emergencyOptOut) continue;
      count += 1;
      if (contact.familyMemberId) coveredIds.add(contact.familyMemberId);
      const name = normalizePerson(contact.contactName);
      if (name) coveredNames.add(name);
    }
    for (const member of members) {
      if (member.emergencyOptOut || archivedMemberIds.has(member.id) || coveredIds.has(member.id) || coveredNames.has(normalizePerson(member.fullName))) continue;
      const listed = member.isEmergencyContact || member.isGuardian || member.relationship === 'PARENT' || (member.relationship === 'SPOUSE' && Boolean(member.mobile?.trim()));
      if (!listed || !canReach(member.mobile, member.email)) continue;
      count += 1;
    }
    return count;
  }
}

function canReach(phone: string | null | undefined, email: string | null | undefined): boolean {
  return Boolean(phone?.trim() || email?.trim());
}

function normalizePerson(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export const dashboardRepository = new DashboardRepository(prisma);
