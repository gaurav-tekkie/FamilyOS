export const assetTypes = [
  'BANK_ACCOUNT',
  'INVESTMENT',
  'INSURANCE',
  'LOAN',
  'PROPERTY',
  'GOLD',
  'DOCUMENT',
  'EMERGENCY_INFO',
  'OTHER',
] as const;

export type AssetType = (typeof assetTypes)[number];
export type AssetStatus = 'ACTIVE' | 'INACTIVE' | 'EXPIRED';

export type FinancialAsset = {
  id: string;
  familyId: string;
  ownerMemberId: string | null;
  createdByUserId: string | null;
  createdByName: string | null;
  visibility: 'PRIVATE' | 'SHARED' | 'HOUSEHOLD' | 'LEGACY';
  assetType: AssetType;
  assetName: string;
  institutionName: string | null;
  assetStatus: AssetStatus | null;
  estimatedValue: number | null;
  maturityDate: string | null;
  renewalDate: string | null;
  documentAvailable: boolean;
  familyAccessible: boolean;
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

export type AssetInput = {
  assetType: AssetType;
  assetName: string;
  institutionName?: string | null;
  estimatedValue?: number | null;
  renewalDate?: string | null;
  maturityDate?: string | null;
  familyAccessible?: boolean;
  documentAvailable?: boolean;
  notes?: string | null;
  policyNumber?: string | null;
  helpline?: string | null;
  isCritical?: boolean;
  ownerMemberId?: string | null;
  visibility?: Exclude<FinancialAsset['visibility'], 'LEGACY'>;
};

export type AssetPatch = Partial<AssetInput> & {
  assetStatus?: AssetStatus | null;
  maturityDate?: string | null;
  renewalDate?: string | null;
  lastReviewedAt?: string | null;
};
