export const assetTypes = ['BANK_ACCOUNT', 'INVESTMENT', 'INSURANCE', 'LOAN', 'PROPERTY', 'GOLD', 'DOCUMENT', 'EMERGENCY_INFO', 'OTHER'] as const;
export const assetStatuses = ['ACTIVE', 'INACTIVE', 'EXPIRED'] as const;
export const relationships = ['SELF', 'SPOUSE', 'CHILD', 'PARENT', 'SIBLING', 'OTHER'] as const;

export type AssetResponse = {
  id: string;
  familyId: string;
  ownerMemberId: string | null;
  createdByUserId: string | null;
  createdByName: string | null;
  assetType: (typeof assetTypes)[number];
  assetName: string;
  institutionName: string | null;
  assetStatus: (typeof assetStatuses)[number] | null;
  estimatedValue: number | null;
  maturityDate: string | null;
  renewalDate: string | null;
  documentAvailable: boolean;
  familyAccessible: boolean;
  visibility: 'PRIVATE' | 'SHARED' | 'HOUSEHOLD' | 'LEGACY';
  sharedWith: { userId: string; canEdit: boolean }[];
  notes: string | null;
  policyNumber: string | null;
  helpline: string | null;
  lastReviewedAt: string | null;
  isDeleted: boolean;
  isCritical: boolean;
  completenessPercentage: number | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type AssetWrite = {
  ownerMemberId?: string | null;
  assetType?: AssetResponse['assetType'];
  assetName?: string;
  institutionName?: string | null;
  assetStatus?: AssetResponse['assetStatus'];
  estimatedValue?: number | null;
  maturityDate?: string | null;
  renewalDate?: string | null;
  documentAvailable?: boolean;
  familyAccessible?: boolean;
  visibility?: Exclude<AssetResponse['visibility'], 'LEGACY'>;
  sharedWithUserIds?: string[];
  sharedEditorIds?: string[];
  notes?: string | null;
  policyNumber?: string | null;
  helpline?: string | null;
  lastReviewedAt?: string | null;
  isCritical?: boolean;
  completenessPercentage?: number;
};

export type NomineeResponse = {
  id: string;
  assetId: string;
  nomineeMemberId: string | null;
  nomineeName: string | null;
  relationship: (typeof relationships)[number] | null;
  percentageShare: number | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type NomineeWrite = {
  nomineeMemberId?: string | null;
  nomineeName?: string | null;
  relationship?: NomineeResponse['relationship'];
  percentageShare?: number | null;
};
