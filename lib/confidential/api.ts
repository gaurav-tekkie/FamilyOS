import { api, ApiError } from '@/lib/api/client';

export type ConfidentialInstruction = {
  id: string;
  familyId: string;
  instructionTitle: string;
  instructionCategory: string;
  instructionText: string | null;
  confidentialityLevel: string;
  releaseTrigger: string;
  accessScope: string;
  isActive: boolean;
  isReleased: boolean;
  isDeleted: boolean;
};

export const releaseTriggers = ['MANUAL', 'INACTIVITY', 'DEATH_VERIFIED', 'DUAL_APPROVAL', 'EMERGENCY'] as const;

export type ConfidentialInput = {
  instructionTitle: string;
  instructionCategory: string;
  instructionText: string;
  releaseTrigger: (typeof releaseTriggers)[number];
};

export type ConfidentialAudit = {
  id: string;
  actionType: string;
  actionTimestamp: string;
};

export function listConfidential(includeDeleted = false): Promise<ConfidentialInstruction[]> {
  return api<ConfidentialInstruction[]>(includeDeleted ? '/confidential-instructions?includeDeleted=true' : '/confidential-instructions');
}

export function createConfidential(input: ConfidentialInput): Promise<ConfidentialInstruction> {
  return api<ConfidentialInstruction>('/confidential-instructions', { method: 'POST', body: input });
}

export function updateConfidential(id: string, input: Partial<ConfidentialInput>): Promise<ConfidentialInstruction> {
  return api<ConfidentialInstruction>(`/confidential-instructions/${id}`, { method: 'PATCH', body: input });
}

export function deleteConfidential(id: string): Promise<void> {
  return api<void>(`/confidential-instructions/${id}`, { method: 'DELETE' });
}

export function restoreConfidential(id: string): Promise<ConfidentialInstruction> {
  return api<ConfidentialInstruction>(`/confidential-instructions/${id}/restore`, { method: 'POST' });
}

export function releaseConfidential(id: string, password: string): Promise<ConfidentialInstruction> {
  return api<ConfidentialInstruction>(`/confidential-instructions/${id}/release`, { method: 'POST', body: { password } });
}

export function listConfidentialAudit(id: string): Promise<ConfidentialAudit[]> {
  return api<ConfidentialAudit[]>(`/confidential-instructions/${id}/audit`);
}

export function isMissingFamily(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
