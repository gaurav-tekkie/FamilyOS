import type { Family } from '@/lib/family/types';

export type HomeDashboard = {
  summary: DashboardSummary;
  tasks: UpcomingTask[];
  documents: RecentDocument[];
};

export type DashboardSummary = {
  family: Family;
  memberCount: number;
  overallScore: number | null;
  pendingActions: number;
  unreadNotifications: number;
  documentCount: number;
};

export type UpcomingTask = {
  id: string;
  source: 'finding' | 'asset';
  title: string;
  detail: string;
  dueDate: string | null;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  vaultGroupId: string | null;
  status?: 'OPEN' | 'RESOLVED';
};

export type RecentDocument = {
  id: string;
  fileName: string;
  documentType: string | null;
  uploadedAt: string | null;
  expiryDate: string | null;
  storageUrl: string;
  isSharedWithFamily: boolean;
};

export type LegacyBeneficiary = {
  id: string;
  name: string;
  relationship: string | null;
  assetName: string;
  percentageShare: number | null;
};

export type LegacyExecutor = {
  id: string;
  fullName: string;
  relationship: string;
  isVerified: boolean;
};

export type LegacyRoles = {
  beneficiaries: LegacyBeneficiary[];
  executors: LegacyExecutor[];
};

export type LegacySafeguard = {
  id: string;
  label: string;
  met: boolean;
};

export type LegacyStatus = {
  score: number | null;
  armed: boolean;
  reviewedAt: string | null;
  safeguards: LegacySafeguard[];
};

export type VaultMetric = {
  id: string;
  title: string;
  count: number;
  assetCount: number;
  documentCount: number;
  totalValue: number | null;
  attentionCount: number;
};

export type VaultSummaryCounts = {
  totalRecords: number;
  privateCount: number;
  sharedCount: number;
  documentCount: number;
  privateRecordIds: string[];
  sharedRecordIds: string[];
};
