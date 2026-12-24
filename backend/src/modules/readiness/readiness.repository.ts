import type { FindingSeverity, FindingStatus, OnboardingProgress, Prisma, PrismaClient, ReadinessAssessment, ReadinessFinding, ReadinessScoreHistory } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import type { ScoreInputData } from './scoring.js';

const active = { OR: [{ isDeleted: false }, { isDeleted: null }] };

export type ScoreInput = {
  overallScore: number | null;
  visibilityScore: number | null;
  familyAccessScore: number | null;
  documentationScore: number | null;
  continuityScore: number | null;
  financialHygieneScore: number | null;
  scoringVersion: number;
  assessmentComplete: boolean;
  partialScore: number | null;
  dimensionStatus: Prisma.InputJsonValue;
  coverage: Prisma.InputJsonValue;
  criticalGaps: Prisma.InputJsonValue;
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
    return this.db.readinessScoreHistory.create({
      data: {
        familyId,
        overallScore: scores.overallScore,
        visibilityScore: scores.visibilityScore,
        familyAccessScore: scores.familyAccessScore,
        documentationScore: scores.documentationScore,
        continuityScore: scores.continuityScore,
        financialHygieneScore: scores.financialHygieneScore,
        scoringVersion: scores.scoringVersion,
        assessmentComplete: scores.assessmentComplete,
      },
    });
  }

  listHistory(familyId: string): Promise<Pick<ReadinessScoreHistory, 'overallScore' | 'scoringVersion' | 'assessmentComplete'>[]> {
    return this.db.readinessScoreHistory.findMany({
      where: { familyId },
      select: { overallScore: true, scoringVersion: true, assessmentComplete: true },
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

  findArchivedFinding(familyId: string, findingId: string): Promise<ReadinessFinding | null> {
    return this.db.readinessFinding.findFirst({ where: { id: findingId, familyId, isDeleted: true } });
  }

  purgeFinding(id: string): Promise<ReadinessFinding> {
    return this.db.readinessFinding.delete({ where: { id } });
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

  async scoreInputs(familyId: string): Promise<ScoreInputData> {
    const [assets, documents, members, memberships, setups, helpers, rules, recipients, exclusions, notes, contacts, holds] = await Promise.all([
      this.db.financialAsset.findMany({
        where: { familyId, ...active },
        select: {
          id: true,
          createdByUserId: true,
          assetType: true,
          institutionName: true,
          notes: true,
          documentAvailable: true,
          familyAccessible: true,
          visibility: true,
          lastReviewedAt: true,
          _count: { select: { nominees: true, documents: true } },
        },
      }),
      this.db.document.findMany({
        where: { familyId, ...active },
        select: {
          id: true,
          createdByUserId: true,
          assetId: true,
          documentType: true,
          storageUrl: true,
          expiryDate: true,
          visibility: true,
          isSharedWithFamily: true,
          lastReviewedAt: true,
        },
      }),
      this.db.familyMember.findMany({
        where: { familyId, isDeleted: false },
        select: {
          id: true,
          userId: true,
          relationship: true,
          dateOfBirth: true,
          accessLevel: true,
          isExecutor: true,
          isGuardian: true,
          isEmergencyContact: true,
          emergencyOptOut: true,
        },
      }),
      this.db.familyMembership.findMany({ where: { familyId }, select: { userId: true, role: true } }),
      this.db.legacyPlanSetup.findMany({ where: { familyId }, select: { ownerUserId: true, confirmedAt: true } }),
      this.db.legacyPlanHelper.findMany({ where: { familyId }, select: { ownerUserId: true, memberId: true } }),
      this.db.legacyReleaseRule.findMany({ where: { familyId }, select: { ownerUserId: true } }),
      this.db.legacyItemRecipient.findMany({ where: { familyId }, select: { createdByUserId: true, subjectType: true, subjectId: true } }),
      this.db.legacyItemExclusion.findMany({ where: { familyId }, select: { ownerUserId: true, subjectType: true, subjectId: true } }),
      this.db.confidentialInstruction.findMany({ where: { familyId, isDeleted: false }, select: { id: true, createdByUserId: true } }),
      this.db.emergencyContact.count({ where: { familyId, ...active } }),
      this.db.legacyVerificationCase.findMany({
        where: { familyId, state: 'ON_HOLD' },
        select: { rule: { select: { ownerUserId: true } } },
      }),
    ]);

    const activeOwners = new Set(memberships.map((row) => row.userId));
    const activeSetups = setups.filter((row) => activeOwners.has(row.ownerUserId));
    const activeHelpers = helpers.filter((row) => activeOwners.has(row.ownerUserId));
    const activeRules = rules.filter((row) => activeOwners.has(row.ownerUserId));
    const activeRecipients = recipients.filter((row) => activeOwners.has(row.createdByUserId));
    const activeExclusions = exclusions.filter((row) => activeOwners.has(row.ownerUserId));
    const prepared = new Set(activeRecipients.map((row) => `${row.subjectType}:${row.subjectId}`));
    const excluded = new Set(activeExclusions.map((row) => `${row.ownerUserId}:${row.subjectType}:${row.subjectId}`));
    const held = new Set(holds.map((row) => row.rule.ownerUserId).filter((ownerUserId) => activeOwners.has(ownerUserId)));
    const owners = [...new Set([
      ...memberships.filter((row) => row.role === 'OWNER').map((row) => row.userId),
      ...activeSetups.map((row) => row.ownerUserId),
      ...activeRules.map((row) => row.ownerUserId),
    ])];

    return {
      assets: assets.map((asset) => ({
        id: asset.id,
        createdByUserId: asset.createdByUserId,
        assetType: asset.assetType,
        institutionName: asset.institutionName,
        notes: asset.notes,
        documentAvailable: asset.documentAvailable === true,
        familyAccessible: asset.familyAccessible === true || asset.visibility === 'HOUSEHOLD',
        visibility: asset.visibility,
        lastReviewedAt: asset.lastReviewedAt,
        nomineeCount: asset._count.nominees,
        hasStoredFile: asset._count.documents > 0,
        legacyPrepared: prepared.has(`ASSET:${asset.id}`),
      })),
      documents: documents.map((document) => ({
        id: document.id,
        createdByUserId: document.createdByUserId,
        assetId: document.assetId,
        documentType: document.documentType,
        hasStoredFile: Boolean(document.storageUrl),
        expiryDate: document.expiryDate,
        visibility: document.visibility,
        shared: document.isSharedWithFamily === true || document.visibility === 'HOUSEHOLD' || document.visibility === 'SHARED',
        lastReviewedAt: document.lastReviewedAt,
        legacyPrepared: prepared.has(`DOCUMENT:${document.id}`),
      })),
      members,
      memberships,
      plans: owners.map((ownerUserId) => {
        const setup = activeSetups.find((row) => row.ownerUserId === ownerUserId);
        const eligible = [
          ...assets.filter((asset) => asset.createdByUserId === ownerUserId && !excluded.has(`${ownerUserId}:ASSET:${asset.id}`)).map((asset) => `ASSET:${asset.id}`),
          ...documents.filter((document) => document.createdByUserId === ownerUserId && document.assetId == null && !excluded.has(`${ownerUserId}:DOCUMENT:${document.id}`)).map((document) => `DOCUMENT:${document.id}`),
          ...notes.filter((note) => note.createdByUserId === ownerUserId && !excluded.has(`${ownerUserId}:CONFIDENTIAL:${note.id}`)).map((note) => `CONFIDENTIAL:${note.id}`),
        ];
        return {
          ownerUserId,
          confirmedAt: setup?.confirmedAt ?? null,
          helperMemberIds: activeHelpers.filter((row) => row.ownerUserId === ownerUserId).map((row) => row.memberId),
          recipientCount: eligible.filter((key) => prepared.has(key)).length,
          eligibleItemCount: eligible.length,
          onHold: held.has(ownerUserId),
        };
      }),
      emergencyContactCount: contacts,
    };
  }
}

export const readinessRepository = new ReadinessRepository(prisma);
