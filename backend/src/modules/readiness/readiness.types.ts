export const findingSeverities = ['HIGH', 'MEDIUM', 'LOW'] as const;
export const findingStatuses = ['OPEN', 'RESOLVED'] as const;
export const findingCategories = ['VISIBILITY', 'ACCESS', 'DOCUMENTATION', 'CONTINUITY', 'EMERGENCY', 'INSURANCE', 'NOMINEE', 'OTHER'] as const;

export type DimensionStatus = 'assessed' | 'not_applicable' | 'insufficient' | 'not_assessed';

export type DimensionResponse = {
  key: 'visibilityScore' | 'documentationScore' | 'familyAccessScore' | 'financialHygieneScore' | 'continuityScore';
  label: string;
  score: number | null;
  status: DimensionStatus;
  note: string;
};

export type CoverageResponse = {
  key: string;
  label: string;
  state: 'recorded' | 'unknown';
};

export type ScoreResponse = {
  overallScore: number | null;
  visibilityScore: number | null;
  familyAccessScore: number | null;
  documentationScore: number | null;
  continuityScore: number | null;
  financialHygieneScore: number | null;
};

export type AssessmentResponse = ScoreResponse & {
  id: string;
  familyId: string;
  calculatedAt: string | null;
  createdAt: string | null;
  scoringVersion: number;
  assessmentComplete: boolean;
  partialScore: number | null;
  dimensions: DimensionResponse[];
  coverage: CoverageResponse[];
  criticalGaps: string[];
  scope: 'household' | 'summary';
};

export type HistoryResponse = {
  overallScore: number | null;
  scoringVersion: number;
  assessmentComplete: boolean;
};

export type FindingResponse = {
  id: string;
  familyId: string;
  severity: (typeof findingSeverities)[number];
  status: (typeof findingStatuses)[number];
  category: (typeof findingCategories)[number];
  title: string;
  finding: string;
  recommendation: string | null;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  isActionRequired: boolean;
  isDeleted: boolean;
  createdAt: string | null;
  updatedAt: string | null;
  resolvedAt: string | null;
};

export type FindingWrite = {
  severity?: FindingResponse['severity'];
  status?: FindingResponse['status'];
  category?: FindingResponse['category'];
  title?: string;
  finding?: string;
  recommendation?: string | null;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  isActionRequired?: boolean;
};

export type OnboardingResponse = {
  familyId: string;
  completedPercentage: number;
  createdAt: string | null;
  updatedAt: string | null;
};
