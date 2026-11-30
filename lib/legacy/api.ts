import { api, ApiError } from '@/lib/api/client';

export type ReleaseStatus = 'ACTIVE' | 'PAUSED' | 'DISABLED';

export type LegacyReleaseRule = {
  id: string;
  familyId: string;
  inactivityDays: number | null;
  requiredApprovals: number;
  ownerReleaseEnabled: boolean;
  status: ReleaseStatus;
  createdAt: string;
  updatedAt: string;
};

export type LegacyRuleInput = {
  inactivityDays?: number | null;
  requiredApprovals: number;
  ownerReleaseEnabled: boolean;
  status: ReleaseStatus;
};

export function listRules(): Promise<LegacyReleaseRule[]> {
  return api<LegacyReleaseRule[]>('/legacy-release-rules');
}

export function createRule(input: LegacyRuleInput): Promise<LegacyReleaseRule> {
  return api<LegacyReleaseRule>('/legacy-release-rules', { method: 'POST', body: input });
}

export function updateRule(id: string, input: Partial<LegacyRuleInput>): Promise<LegacyReleaseRule> {
  return api<LegacyReleaseRule>(`/legacy-release-rules/${id}`, { method: 'PATCH', body: input });
}

export function deleteRule(id: string): Promise<void> {
  return api<void>(`/legacy-release-rules/${id}`, { method: 'DELETE' });
}

export function isMissingFamily(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
