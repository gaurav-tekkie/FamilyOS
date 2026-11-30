export const releaseStatuses = ['ACTIVE', 'PAUSED', 'DISABLED'] as const;

export type LegacyRuleResponse = {
  id: string;
  familyId: string;
  inactivityDays: number | null;
  requiredApprovals: number;
  ownerReleaseEnabled: boolean;
  status: (typeof releaseStatuses)[number];
  createdAt: string;
  updatedAt: string;
};

export type LegacyRuleWrite = {
  inactivityDays?: number | null;
  requiredApprovals: number;
  ownerReleaseEnabled: boolean;
  status: LegacyRuleResponse['status'];
};
