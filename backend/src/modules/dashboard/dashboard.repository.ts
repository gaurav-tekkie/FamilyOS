import type { FinancialAsset, ReadinessAssessment, PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const active = { OR: [{ isDeleted: false }, { isDeleted: null }] };

export class DashboardRepository {
  constructor(private readonly db: PrismaClient) {}

  memberCount(familyId: string): Promise<number> {
    return this.db.familyMember.count({ where: { familyId, isDeleted: false } });
  }

  documentCount(familyId: string): Promise<number> {
    return this.db.document.count({ where: { familyId, ...active } });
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

  vaultAssets(familyId: string) {
    return this.db.financialAsset.findMany({
      where: { familyId, ...active },
      select: {
        id: true,
        assetName: true,
        assetType: true,
        estimatedValue: true,
        documentAvailable: true,
        assetStatus: true,
        renewalDate: true,
        maturityDate: true,
      },
    });
  }

  legacyRule(familyId: string) {
    return this.db.legacyReleaseRule.findUnique({
      where: { familyId },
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

  vaultDocuments(familyId: string) {
    return this.db.document.findMany({
      where: { familyId, ...active },
      select: { assetId: true, documentType: true, expiryDate: true, storageUrl: true },
    });
  }

  homeDocuments(familyId: string) {
    return this.db.document.findMany({
      where: { familyId, ...active },
      select: {
        id: true,
        fileName: true,
        documentType: true,
        expiryDate: true,
        assetId: true,
        storageUrl: true,
        uploadedAt: true,
        isSharedWithFamily: true,
      },
    });
  }

  emergencyContactCount(familyId: string): Promise<number> {
    return this.db.emergencyContact.count({ where: { familyId, ...active } });
  }
}

export const dashboardRepository = new DashboardRepository(prisma);
