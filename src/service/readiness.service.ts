import type { FindingSeverity, FindingStatus, OnboardingProgress, ReadinessAssessment, ReadinessFinding, ReadinessScoreHistory } from '@prisma/client';
import { decimal, iso } from '../controller/request.js';
import type { AssessmentResponse, FindingResponse, FindingWrite, HistoryResponse, OnboardingResponse } from '../dto/readiness.dto.js';
import { AppError } from '../exception/app-error.js';
import { ReadinessRepository, type ScoreInput } from '../repository/readiness.repository.js';
import { FamilyService } from './families.service.js';

export class ReadinessService {
  constructor(
    private readonly readiness: ReadinessRepository,
    private readonly families: FamilyService,
  ) {}

  async get(familyId: string, actorId: string): Promise<AssessmentResponse> {
    await this.families.authorizeMember(familyId, actorId);
    const assessment = await this.readiness.findAssessment(familyId);
    if (!assessment) {
      throw new AppError(404, 'Not Found', 'Readiness assessment not found');
    }
    return toAssessment(assessment);
  }

  async calculate(familyId: string, actorId: string): Promise<AssessmentResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const source = await this.readiness.scoreInputs(familyId);
    const assetCount = source.assets.length;
    const memberCount = source.members.length;
    const visibilityScore = ratio(source.assets.filter((asset) => asset.familyAccessible).length, assetCount);
    const documentationScore = ratio(source.assets.filter((asset) => asset.documentAvailable).length, assetCount);
    const familyAccessScore = ratio(source.members.filter((member) => member.accessLevel > 0).length, memberCount);
    const financialHygieneScore = ratio(
      source.assets.filter((asset) => asset.estimatedValue != null && asset.assetStatus !== 'EXPIRED').length,
      assetCount,
    );
    const continuityScore = continuity(source.members.some((member) => member.isExecutor || member.isGuardian), source.hasLegacyRule);
    const overallScore = round((visibilityScore + documentationScore + familyAccessScore + financialHygieneScore + continuityScore) / 5);
    const scores: ScoreInput = {
      overallScore,
      visibilityScore,
      familyAccessScore,
      documentationScore,
      continuityScore,
      financialHygieneScore,
    };
    const assessment = await this.readiness.saveAssessment(familyId, scores);
    await this.readiness.addHistory(familyId, scores);
    return toAssessment(assessment);
  }

  async history(familyId: string, actorId: string): Promise<HistoryResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    return (await this.readiness.listHistory(familyId)).map(toHistory);
  }

  async listFindings(familyId: string, actorId: string, includeDeleted: boolean, status?: FindingStatus, severity?: FindingSeverity): Promise<FindingResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    return (await this.readiness.listFindings(familyId, includeDeleted, status, severity)).map(toFinding);
  }

  async createFinding(familyId: string, actorId: string, input: FindingWrite): Promise<FindingResponse> {
    await this.families.authorizeManager(familyId, actorId);
    if (!input.severity || !input.category || !input.title || !input.finding) {
      throw new AppError(400, 'Bad Request', 'Severity, category, title, and finding are required');
    }
    const finding = await this.readiness.createFinding({
      familyId,
      severity: input.severity,
      category: input.category,
      title: input.title.trim(),
      finding: input.finding.trim(),
      recommendation: input.recommendation ?? null,
      relatedEntityType: input.relatedEntityType ?? null,
      relatedEntityId: input.relatedEntityId ?? null,
      isActionRequired: input.isActionRequired ?? true,
      isDeleted: false,
    });
    return toFinding(finding);
  }

  async updateFinding(familyId: string, findingId: string, actorId: string, input: FindingWrite): Promise<FindingResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const current = await this.requireFinding(familyId, findingId);
    const finding = await this.readiness.updateFinding(current.id, {
      severity: input.severity,
      status: input.status,
      category: input.category,
      title: input.title?.trim(),
      finding: input.finding?.trim(),
      recommendation: input.recommendation,
      relatedEntityType: input.relatedEntityType,
      relatedEntityId: input.relatedEntityId,
      isActionRequired: input.isActionRequired,
      resolvedAt: input.status === 'RESOLVED' ? new Date() : input.status === 'OPEN' ? null : undefined,
      updatedAt: new Date(),
    });
    return toFinding(finding);
  }

  async removeFinding(familyId: string, findingId: string, actorId: string): Promise<void> {
    await this.families.authorizeManager(familyId, actorId);
    const finding = await this.requireFinding(familyId, findingId);
    await this.readiness.updateFinding(finding.id, { isDeleted: true, updatedAt: new Date() });
  }

  async resolveFinding(familyId: string, findingId: string, actorId: string): Promise<FindingResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const finding = await this.requireFinding(familyId, findingId);
    const resolved = await this.readiness.updateFinding(finding.id, {
      status: 'RESOLVED',
      resolvedAt: new Date(),
      updatedAt: new Date(),
    });
    return toFinding(resolved);
  }

  async getOnboarding(familyId: string, actorId: string): Promise<OnboardingResponse> {
    await this.families.authorizeMember(familyId, actorId);
    const progress = await this.readiness.findOnboarding(familyId);
    if (!progress) {
      throw new AppError(404, 'Not Found', 'Onboarding progress not found');
    }
    return toOnboarding(progress);
  }

  async saveOnboarding(familyId: string, actorId: string, completedPercentage: number): Promise<OnboardingResponse> {
    await this.families.authorizeManager(familyId, actorId);
    return toOnboarding(await this.readiness.saveOnboarding(familyId, completedPercentage));
  }

  private async requireFinding(familyId: string, findingId: string): Promise<ReadinessFinding> {
    const finding = await this.readiness.findFinding(familyId, findingId);
    if (!finding) {
      throw new AppError(404, 'Not Found', 'Finding not found');
    }
    return finding;
  }
}

function ratio(part: number, total: number): number {
  if (total === 0) {
    return 0;
  }
  return round((part / total) * 100);
}

function continuity(hasRole: boolean, hasRule: boolean): number {
  if (hasRole && hasRule) {
    return 100;
  }
  if (hasRole || hasRule) {
    return 50;
  }
  return 0;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function toAssessment(assessment: ReadinessAssessment): AssessmentResponse {
  return {
    id: assessment.id,
    familyId: assessment.familyId,
    overallScore: decimal(assessment.overallScore),
    visibilityScore: decimal(assessment.visibilityScore),
    familyAccessScore: decimal(assessment.familyAccessScore),
    documentationScore: decimal(assessment.documentationScore),
    continuityScore: decimal(assessment.continuityScore),
    financialHygieneScore: decimal(assessment.financialHygieneScore),
    calculatedAt: iso(assessment.calculatedAt),
    createdAt: iso(assessment.createdAt),
  };
}

function toHistory(row: ReadinessScoreHistory): HistoryResponse {
  return {
    id: row.id,
    familyId: row.familyId,
    overallScore: decimal(row.overallScore) ?? 0,
    visibilityScore: decimal(row.visibilityScore) ?? 0,
    familyAccessScore: decimal(row.familyAccessScore) ?? 0,
    documentationScore: decimal(row.documentationScore) ?? 0,
    continuityScore: decimal(row.continuityScore) ?? 0,
    financialHygieneScore: decimal(row.financialHygieneScore) ?? 0,
    calculatedAt: row.calculatedAt.toISOString(),
  };
}

function toFinding(finding: ReadinessFinding): FindingResponse {
  return {
    id: finding.id,
    familyId: finding.familyId,
    severity: finding.severity,
    status: finding.status,
    category: finding.category,
    title: finding.title,
    finding: finding.finding,
    recommendation: finding.recommendation,
    relatedEntityType: finding.relatedEntityType,
    relatedEntityId: finding.relatedEntityId,
    isActionRequired: finding.isActionRequired ?? true,
    isDeleted: finding.isDeleted ?? false,
    createdAt: iso(finding.createdAt),
    updatedAt: iso(finding.updatedAt),
    resolvedAt: iso(finding.resolvedAt),
  };
}

function toOnboarding(progress: OnboardingProgress): OnboardingResponse {
  return {
    familyId: progress.familyId,
    completedPercentage: decimal(progress.completedPercentage) ?? 0,
    createdAt: iso(progress.createdAt),
    updatedAt: iso(progress.updatedAt),
  };
}
