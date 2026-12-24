import { api, ApiError } from '@/lib/api/client';

export type ReadinessDimension = {
  key: 'visibilityScore' | 'documentationScore' | 'familyAccessScore' | 'financialHygieneScore' | 'continuityScore';
  label: string;
  score: number | null;
  status: 'assessed' | 'not_applicable' | 'insufficient' | 'not_assessed';
  note: string;
};

export type ReadinessCoverage = {
  key: string;
  label: string;
  state: 'recorded' | 'unknown';
};

export type ReadinessAssessment = {
  id: string;
  familyId: string;
  overallScore: number | null;
  visibilityScore: number | null;
  familyAccessScore: number | null;
  documentationScore: number | null;
  continuityScore: number | null;
  financialHygieneScore: number | null;
  calculatedAt: string | null;
  createdAt: string | null;
  scoringVersion?: number;
  assessmentComplete?: boolean;
  partialScore?: number | null;
  dimensions?: ReadinessDimension[];
  coverage?: ReadinessCoverage[];
  criticalGaps?: string[];
  scope?: 'household' | 'summary';
};

export type ReadinessHistory = {
  overallScore: number | null;
  scoringVersion?: number;
  assessmentComplete?: boolean;
};

export type ReadinessFinding = {
  id: string;
  familyId: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  status: 'OPEN' | 'RESOLVED';
  category: string;
  title: string;
  finding: string;
  recommendation: string | null;
  isActionRequired: boolean;
  isDeleted: boolean;
};

export function getAssessment(): Promise<ReadinessAssessment> {
  return api<ReadinessAssessment>('/readiness-assessment');
}

export function calculateAssessment(): Promise<ReadinessAssessment> {
  return api<ReadinessAssessment>('/readiness-assessment/calculate', { method: 'POST' });
}

export const findingSeverities = ['HIGH', 'MEDIUM', 'LOW'] as const;
export const findingCategories = ['VISIBILITY', 'ACCESS', 'DOCUMENTATION', 'CONTINUITY', 'EMERGENCY', 'INSURANCE', 'NOMINEE', 'OTHER'] as const;

export type FindingInput = {
  severity: (typeof findingSeverities)[number];
  category: (typeof findingCategories)[number];
  title: string;
  finding: string;
};

export function listFindings(includeDeleted = false): Promise<ReadinessFinding[]> {
  return api<ReadinessFinding[]>(`/readiness-assessment/findings${includeDeleted ? '?includeDeleted=true' : ''}`);
}

export function archiveFinding(id: string): Promise<void> {
  return api<void>(`/readiness-assessment/findings/${id}`, { method: 'DELETE' });
}

export function restoreFinding(id: string): Promise<ReadinessFinding> {
  return api<ReadinessFinding>(`/readiness-assessment/findings/${id}/restore`, { method: 'POST' });
}

export function purgeFinding(id: string): Promise<void> {
  return api<void>(`/readiness-assessment/findings/${id}/purge`, { method: 'POST' });
}

export function createFinding(input: FindingInput): Promise<ReadinessFinding> {
  return api<ReadinessFinding>('/readiness-assessment/findings', { method: 'POST', body: input });
}

export function listHistory(): Promise<ReadinessHistory[]> {
  return api<ReadinessHistory[]>('/readiness-assessment/history');
}

export type OnboardingProgress = {
  familyId: string;
  completedPercentage: number;
};

export function resolveFinding(id: string): Promise<ReadinessFinding> {
  return api<ReadinessFinding>(`/readiness-assessment/findings/${id}/resolve`, { method: 'POST' });
}

export function getOnboarding(): Promise<OnboardingProgress> {
  return api<OnboardingProgress>('/readiness-assessment/onboarding');
}

export function saveOnboarding(completedPercentage: number): Promise<OnboardingProgress> {
  return api<OnboardingProgress>('/readiness-assessment/onboarding', { method: 'PUT', body: { completedPercentage } });
}

export function isMissingAssessment(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
