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

export type LegacyVerification = {
  automationEnabled: boolean;
  explanation: string;
  inactivityDays: number | null;
  requiredApprovals: number;
  lastOwnerCheckInAt: string | null;
  nextCheckInAt: string | null;
  state: string | null;
  needsCheckIn: boolean;
  needsPassword: boolean;
  requestId: string | null;
  disputeRequestId?: string | null;
  ownDisputedRequestId?: string | null;
  disputeCorrection?: { id: string; status: string; reportedAt: string } | null;
  eligibleHelperCount?: number;
  helperPlanStatus?: string;
  helperPlanMessage?: string;
  automaticReleaseActive?: boolean;
  designated: { subjectType: string; subjectId: string; title: string; recipientCount: number }[];
};

export function verificationStatus(): Promise<LegacyVerification> {
  return api<LegacyVerification>('/legacy-release-rules/verification');
}

export function confirmLegacyCheckIn(password?: string): Promise<LegacyVerification> {
  return api<LegacyVerification>('/legacy-release-rules/verification/check-in', { method: 'POST', body: password ? { password } : {} });
}

export type RecipientPerson = {
  memberId: string;
  name: string;
  relationship: string;
  eligible: boolean;
  unavailableReason: string | null;
};

export type RecipientAssignment = {
  memberId: string;
  released: boolean;
};

export type LegacyCatalogItem = {
  subjectType: 'DOCUMENT' | 'ASSET' | 'CONFIDENTIAL';
  subjectId: string;
  title: string;
  kind: string;
  note: string | null;
  category?: string;
  attachedCount?: number;
  status: 'needs_recipient' | 'ready' | 'verification_pending' | 'released' | 'cancelled';
  recipients: RecipientAssignment[];
};

export type UnavailableLegacyItem = {
  subjectType: 'DOCUMENT' | 'ASSET';
  subjectId: string;
  title: string;
  reason: string;
};

export type RecipientCatalog = {
  canManage: boolean;
  summary: string;
  items: LegacyCatalogItem[];
  people: RecipientPerson[];
  unavailableItems?: UnavailableLegacyItem[];
};

export type LegacySetupItem = { subjectType: LegacyCatalogItem['subjectType']; subjectId: string };

export type LegacyPlanSetup = {
  currentStep: number;
  confirmedAt: string | null;
  selectedItems: LegacySetupItem[];
  exclusions: LegacySetupItem[];
  helperMemberIds?: string[];
  ruleStatus?: 'ACTIVE' | 'PAUSED' | 'DISABLED' | null;
  hasExistingPlan: boolean;
  completeness: {
    eligibleCount: number;
    preparedCount: number;
    remainingCount: number;
    remaining: { subjectType: LegacyCatalogItem['subjectType']; subjectId: string; title: string; category?: string }[];
  };
};

export function readLegacySetup(): Promise<LegacyPlanSetup> {
  return api<LegacyPlanSetup>('/legacy-release-rules/setup');
}

export function saveLegacySetup(input: { currentStep: number; selectedItems: LegacySetupItem[] }): Promise<{ currentStep: number }> {
  return api<{ currentStep: number }>('/legacy-release-rules/setup', { method: 'PUT', body: input });
}

export function saveLegacyExclusions(items: LegacySetupItem[]): Promise<LegacyPlanSetup> {
  return api<LegacyPlanSetup>('/legacy-release-rules/setup/exclusions', { method: 'PUT', body: { items } });
}

export function saveLegacyHelpers(memberIds: string[]): Promise<LegacyPlanSetup> {
  return api<LegacyPlanSetup>('/legacy-release-rules/setup/helpers', { method: 'PUT', body: { memberIds } });
}

export type LegacyConfirmation = {
  password?: string;
  deviceToken?: string;
};

export function confirmLegacySetup(confirmation: LegacyConfirmation): Promise<LegacyPlanSetup> {
  return api<LegacyPlanSetup>('/legacy-release-rules/setup/confirm', { method: 'POST', body: confirmation });
}

export function activateLegacySetup(confirmation: LegacyConfirmation | string): Promise<LegacyPlanSetup> {
  return api<LegacyPlanSetup>('/legacy-release-rules/setup/activate', { method: 'POST', body: typeof confirmation === 'string' ? { password: confirmation } : confirmation });
}

export function deleteLegacyPlan(confirmation: LegacyConfirmation | string): Promise<LegacyPlanSetup> {
  return api<LegacyPlanSetup>('/legacy-release-rules/setup/delete', { method: 'POST', body: typeof confirmation === 'string' ? { password: confirmation } : confirmation });
}

export function recipientCatalog(): Promise<RecipientCatalog> {
  return api<RecipientCatalog>('/legacy-release-rules/verification/catalog');
}

export function saveRecipients(input: { subjectType: LegacyCatalogItem['subjectType']; subjectId: string; memberIds: string[]; password: string }): Promise<RecipientCatalog> {
  return api<RecipientCatalog>('/legacy-release-rules/verification/recipients', { method: 'PUT', body: input });
}

export function saveRecipientBatch(input: LegacyConfirmation & { items: { subjectType: LegacyCatalogItem['subjectType']; subjectId: string; memberIds: string[] }[] }): Promise<RecipientCatalog> {
  return api<RecipientCatalog>('/legacy-release-rules/verification/recipients/batch', { method: 'PUT', body: input });
}

export function respondToVerification(requestId: string, decision: 'APPROVE' | 'DISPUTE', password: string): Promise<LegacyVerification> {
  return api<LegacyVerification>(`/legacy-release-rules/verification/requests/${requestId}`, {
    method: 'POST',
    body: { decision, password },
  });
}

export function reportDisputeMistake(requestId: string, password: string): Promise<{ id: string; status: string; caseState: string }> {
  return api(`/legacy-release-rules/verification/requests/${requestId}/mistake`, {
    method: 'POST',
    body: { password },
  });
}

export function isMissingFamily(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
