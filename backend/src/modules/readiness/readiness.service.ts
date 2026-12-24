import type { FindingSeverity, FindingStatus, OnboardingProgress, ReadinessAssessment, ReadinessFinding, ReadinessScoreHistory } from '@prisma/client';
import { decimal, iso } from '../../utils/http.js';
import { AppError } from '../../utils/app-error.js';
import type { FamilyService } from '../families/family.service.js';
import type { AssessmentResponse, CoverageResponse, DimensionResponse, FindingResponse, FindingWrite, HistoryResponse, OnboardingResponse } from './readiness.types.js';
import type { ReadinessRepository, ScoreInput } from './readiness.repository.js';
import { historyVersion, scoreReadiness } from './scoring.js';

export class ReadinessService {
  constructor(
    private readonly readiness: ReadinessRepository,
    private readonly families: FamilyService,
  ) {}

  async get(familyId: string, actorId: string): Promise<AssessmentResponse> {
    await this.families.authorizeMember(familyId, actorId);
    const assessment = await this.readiness.findAssessment(familyId);
    if (!assessment) throw new AppError(404, 'Not Found', 'Readiness assessment not found');
    return this.present(familyId, actorId, assessment);
  }

  async calculate(familyId: string, actorId: string): Promise<AssessmentResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const scored = scoreReadiness(await this.readiness.scoreInputs(familyId));
    const scores: ScoreInput = {
      overallScore: scored.overallScore,
      visibilityScore: scored.visibilityScore,
      familyAccessScore: scored.familyAccessScore,
      documentationScore: scored.documentationScore,
      continuityScore: scored.continuityScore,
      financialHygieneScore: scored.financialHygieneScore,
      scoringVersion: scored.scoringVersion,
      assessmentComplete: scored.assessmentComplete,
      partialScore: scored.partialScore,
      dimensionStatus: scored.dimensions,
      coverage: scored.coverage,
      criticalGaps: scored.criticalGaps,
    };
    const assessment = await this.readiness.saveAssessment(familyId, scores);
    await this.readiness.addHistory(familyId, scores);
    return this.present(familyId, actorId, assessment);
  }

  async history(familyId: string, actorId: string): Promise<HistoryResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    return (await this.readiness.listHistory(familyId)).map(toHistory);
  }

  async listFindings(familyId: string, actorId: string, includeDeleted: boolean, status?: FindingStatus, severity?: FindingSeverity): Promise<FindingResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    if (!(await this.canSeeHouseholdReadiness(familyId, actorId))) return [];
    return (await this.readiness.listFindings(familyId, includeDeleted, status, severity)).map(toFinding);
  }

  async createFinding(familyId: string, actorId: string, input: FindingWrite): Promise<FindingResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    if (!input.severity || !input.category || !input.title || !input.finding) {
      throw new AppError(400, 'Bad Request', 'Severity, category, title, and finding are required');
    }
    return toFinding(await this.readiness.createFinding({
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
    }));
  }

  async updateFinding(familyId: string, findingId: string, actorId: string, input: FindingWrite): Promise<FindingResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const current = await this.requireFinding(familyId, findingId);
    return toFinding(await this.readiness.updateFinding(current.id, {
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
    }));
  }

  async removeFinding(familyId: string, findingId: string, actorId: string): Promise<void> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const finding = await this.requireFinding(familyId, findingId);
    if (finding.status !== 'RESOLVED') throw new AppError(400, 'Bad Request', 'Resolve the finding before archiving it');
    await this.readiness.updateFinding(finding.id, { isDeleted: true, archivedAt: new Date(), updatedAt: new Date() });
  }

  async restoreFinding(familyId: string, findingId: string, actorId: string): Promise<FindingResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const finding = await this.readiness.findArchivedFinding(familyId, findingId);
    if (!finding) throw new AppError(404, 'Not Found', 'Finding not found');
    return toFinding(await this.readiness.updateFinding(finding.id, { isDeleted: false, archivedAt: null, updatedAt: new Date() }));
  }

  async purgeFinding(familyId: string, findingId: string, actorId: string): Promise<void> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const finding = await this.readiness.findArchivedFinding(familyId, findingId);
    if (!finding) throw new AppError(404, 'Not Found', 'Finding not found');
    await this.readiness.purgeFinding(finding.id);
  }

  async resolveFinding(familyId: string, findingId: string, actorId: string): Promise<FindingResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const finding = await this.requireFinding(familyId, findingId);
    return toFinding(await this.readiness.updateFinding(finding.id, { status: 'RESOLVED', resolvedAt: new Date(), updatedAt: new Date() }));
  }

  async getOnboarding(familyId: string, actorId: string): Promise<OnboardingResponse> {
    await this.families.authorizeMember(familyId, actorId);
    const progress = await this.readiness.findOnboarding(familyId);
    if (!progress) throw new AppError(404, 'Not Found', 'Onboarding progress not found');
    return toOnboarding(progress);
  }

  async saveOnboarding(familyId: string, actorId: string, completedPercentage: number): Promise<OnboardingResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    return toOnboarding(await this.readiness.saveOnboarding(familyId, completedPercentage));
  }

  private async canSeeHouseholdReadiness(familyId: string, actorId: string): Promise<boolean> {
    const standing = await this.families.membershipStanding(familyId, actorId);
    return standing.role === 'OWNER' || standing.accessLevel >= 4 || standing.role === 'ADMIN';
  }

  private async present(familyId: string, actorId: string, assessment: ReadinessAssessment): Promise<AssessmentResponse> {
    const full = toAssessment(assessment);
    if (await this.canSeeHouseholdReadiness(familyId, actorId)) return { ...full, scope: 'household' };
    return redactAssessment(full);
  }

  private async requireFinding(familyId: string, findingId: string): Promise<ReadinessFinding> {
    const finding = await this.readiness.findFinding(familyId, findingId);
    if (!finding) throw new AppError(404, 'Not Found', 'Finding not found');
    return finding;
  }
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
    scoringVersion: historyVersion(assessment.scoringVersion),
    assessmentComplete: assessment.assessmentComplete ?? true,
    partialScore: decimal(assessment.partialScore),
    dimensions: readDimensions(assessment.dimensionStatus),
    coverage: readCoverage(assessment.coverage),
    criticalGaps: readGaps(assessment.criticalGaps),
    scope: 'household',
  };
}

function redactAssessment(assessment: AssessmentResponse): AssessmentResponse {
  return {
    ...assessment,
    scope: 'summary',
    visibilityScore: null,
    familyAccessScore: null,
    documentationScore: null,
    continuityScore: null,
    financialHygieneScore: null,
    coverage: [],
    criticalGaps: assessment.assessmentComplete
      ? []
      : ['Household readiness is incomplete. The Owner or a Full Access member can review the household details.'],
    dimensions: assessment.dimensions.map((dimension) => ({
      ...dimension,
      score: null,
      note: dimension.status === 'insufficient' || dimension.status === 'not_assessed'
        ? 'This household area still needs a manager review.'
        : 'This household area has been assessed.',
    })),
  };
}

function toHistory(row: Pick<ReadinessScoreHistory, 'overallScore' | 'scoringVersion' | 'assessmentComplete'>): HistoryResponse {
  return {
    overallScore: decimal(row.overallScore),
    scoringVersion: historyVersion(row.scoringVersion),
    assessmentComplete: row.assessmentComplete ?? true,
  };
}

function readDimensions(value: ReadinessAssessment['dimensionStatus']): DimensionResponse[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return [];
    const key = 'key' in row ? row.key : null;
    const label = 'label' in row ? row.label : null;
    const status = 'status' in row ? row.status : null;
    const note = 'note' in row ? row.note : null;
    const score = 'score' in row ? row.score : null;
    if (
      (key === 'visibilityScore' || key === 'documentationScore' || key === 'familyAccessScore' || key === 'financialHygieneScore' || key === 'continuityScore')
      && typeof label === 'string'
      && (status === 'assessed' || status === 'not_applicable' || status === 'insufficient' || status === 'not_assessed')
      && typeof note === 'string'
    ) {
      return [{ key, label, status, note, score: typeof score === 'number' ? score : null }];
    }
    return [];
  });
}

function readCoverage(value: ReadinessAssessment['coverage']): CoverageResponse[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return [];
    const key = 'key' in row ? row.key : null;
    const label = 'label' in row ? row.label : null;
    const state = 'state' in row ? row.state : null;
    if (typeof key === 'string' && typeof label === 'string' && (state === 'recorded' || state === 'unknown')) {
      return [{ key, label, state }];
    }
    return [];
  });
}

function readGaps(value: ReadinessAssessment['criticalGaps']): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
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
