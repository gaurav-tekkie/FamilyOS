import type { FindingSeverity, FindingStatus, OnboardingProgress, Prisma, PrismaClient, ReadinessAssessment, ReadinessFinding, ReadinessScoreHistory } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const active = { OR: [{ isDeleted: false }, { isDeleted: null }] };

export type ScoreInput = {
  overallScore: number;
  visibilityScore: number;
  familyAccessScore: number;
  documentationScore: number;
  continuityScore: number;
  financialHygieneScore: number;
};

export class ReadinessRepository {
  constructor(private readonly db: PrismaClient) {}

  findAssessment(familyId: string): Promise<ReadinessAssessment | null> {
    return this.db.readinessAssessment.findUnique({ where: { familyId } });
  }

  saveAssessment(familyId: string, scores: ScoreInput): Promise<ReadinessAssessment> {
    const calculatedAt = new Date();
    return this.db.readinessAssessment.upsert({
      where: { familyId },
      create: { familyId, ...scores, calculatedAt },
      update: { ...scores, calculatedAt },
    });
  }

  addHistory(familyId: string, scores: ScoreInput): Promise<ReadinessScoreHistory> {
    return this.db.readinessScoreHistory.create({ data: { familyId, ...scores } });
  }

  listHistory(familyId: string): Promise<{ overallScore: ReadinessScoreHistory['overallScore'] }[]> {
    return this.db.readinessScoreHistory.findMany({
      where: { familyId },
      select: { overallScore: true },
      orderBy: { calculatedAt: 'desc' },
      take: 12,
    });
  }

  listFindings(familyId: string, includeDeleted: boolean, status?: FindingStatus, severity?: FindingSeverity): Promise<ReadinessFinding[]> {
    return this.db.readinessFinding.findMany({
      where: { familyId, ...(includeDeleted ? {} : active), ...(status ? { status } : {}), ...(severity ? { severity } : {}) },
      orderBy: { createdAt: 'desc' },
    });
  }

  findFinding(familyId: string, findingId: string): Promise<ReadinessFinding | null> {
    return this.db.readinessFinding.findFirst({ where: { id: findingId, familyId, ...active } });
  }

  createFinding(data: Prisma.ReadinessFindingUncheckedCreateInput): Promise<ReadinessFinding> {
    return this.db.readinessFinding.create({ data });
  }

  updateFinding(id: string, data: Prisma.ReadinessFindingUncheckedUpdateInput): Promise<ReadinessFinding> {
    return this.db.readinessFinding.update({ where: { id }, data });
  }

  findOnboarding(familyId: string): Promise<OnboardingProgress | null> {
    return this.db.onboardingProgress.findUnique({ where: { familyId } });
  }

  saveOnboarding(familyId: string, completedPercentage: number): Promise<OnboardingProgress> {
    return this.db.onboardingProgress.upsert({
      where: { familyId },
      create: { familyId, completedPercentage },
      update: { completedPercentage, updatedAt: new Date() },
    });
  }

  async scoreInputs(familyId: string): Promise<{
    assets: { familyAccessible: boolean | null; documentAvailable: boolean | null; estimatedValue: unknown; assetStatus: string | null }[];
    members: { accessLevel: number; isExecutor: boolean; isGuardian: boolean }[];
    hasLegacyRule: boolean;
  }> {
    const [assets, members, legacy] = await Promise.all([
      this.db.financialAsset.findMany({
        where: { familyId, ...active },
        select: { familyAccessible: true, documentAvailable: true, estimatedValue: true, assetStatus: true },
      }),
      this.db.familyMember.findMany({
        where: { familyId, isDeleted: false },
        select: { accessLevel: true, isExecutor: true, isGuardian: true },
      }),
      this.db.legacyReleaseRule.findUnique({ where: { familyId }, select: { id: true } }),
    ]);
    return { assets, members, hasLegacyRule: legacy !== null };
  }
}

export const readinessRepository = new ReadinessRepository(prisma);
