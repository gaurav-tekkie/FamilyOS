export const instructionCategories = ['EMERGENCY', 'BANKING', 'INVESTMENTS', 'INSURANCE', 'PROPERTY', 'LEGAL', 'FAMILY', 'LEGACY', 'OTHER'] as const;
export const confidentialityLevels = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export const releaseTriggers = ['MANUAL', 'INACTIVITY', 'DEATH_VERIFIED', 'DUAL_APPROVAL', 'EMERGENCY'] as const;
export const accessScopes = ['SPECIFIC_MEMBER', 'EXECUTORS', 'BENEFICIARIES', 'ALL_ADULTS', 'FAMILY'] as const;
export const auditActions = ['CREATED', 'UPDATED', 'VIEWED', 'RELEASED', 'DELETED'] as const;

export type InstructionResponse = {
  id: string;
  familyId: string;
  createdById: string;
  category: (typeof instructionCategories)[number];
  title: string;
  instructionText: string;
  priorityOrder: number | null;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

export type InstructionWrite = {
  category?: (typeof instructionCategories)[number];
  title?: string;
  instructionText?: string;
  priorityOrder?: number;
  isActive?: boolean;
};

export type ConfidentialResponse = {
  id: string;
  familyId: string;
  createdByUserId: string;
  instructionTitle: string;
  instructionCategory: (typeof instructionCategories)[number];
  instructionText: string | null;
  confidentialityLevel: (typeof confidentialityLevels)[number];
  releaseTrigger: (typeof releaseTriggers)[number];
  releaseAfterDays: number | null;
  accessScope: (typeof accessScopes)[number];
  recipientMemberId: string | null;
  isActive: boolean;
  isReleased: boolean;
  isDeleted: boolean;
  releasedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ConfidentialWrite = {
  instructionTitle?: string;
  instructionCategory?: (typeof instructionCategories)[number];
  instructionText?: string;
  confidentialityLevel?: (typeof confidentialityLevels)[number];
  releaseTrigger?: (typeof releaseTriggers)[number];
  releaseAfterDays?: number | null;
  accessScope?: (typeof accessScopes)[number];
  recipientMemberId?: string | null;
  isActive?: boolean;
};

export type AuditResponse = {
  id: string;
  instructionId: string;
  performedByUserId: string;
  performedForMemberId: string | null;
  actionType: (typeof auditActions)[number];
  actionComments: string | null;
  actionTimestamp: string;
};
