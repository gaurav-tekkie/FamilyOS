import { dateOnly, decimal, iso } from '../../utils/http.js';
import { familyRepository } from '../families/index.js';
import type { FamilyService } from '../families/family.service.js';
import { canViewDocument, storedVisibility } from '../vault/permissions.js';
import type { FamilyResponse } from '../families/families.types.js';
import type { DashboardRepository } from './dashboard.repository.js';

export type DashboardSummary = {
  family: FamilyResponse;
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

export type HomeDashboard = {
  summary: DashboardSummary;
  tasks: UpcomingTask[];
  documents: RecentDocument[];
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

export class DashboardService {
  constructor(
    private readonly dashboard: DashboardRepository,
    private readonly families: FamilyService,
  ) {}

  async home(actorId: string): Promise<HomeDashboard> {
    const family = await this.families.currentFamily(actorId);
    const scope = await this.viewScope(family.id, actorId);
    const [assets, storedDocuments, memberCount, unreadNotifications, assessment] = await Promise.all([
      this.assetsFor(family.id, actorId),
      this.homeDocumentsFor(family.id, actorId),
      this.dashboard.memberCount(family.id),
      this.dashboard.unreadCount(family.id, actorId),
      this.dashboard.assessment(family.id),
    ]);
    const visibleAssets = assets.filter((asset) => canSeeAsset(scope, actorId, asset));
    const visibleAssetIds = new Set(visibleAssets.map((asset) => asset.id));
    const documents = storedDocuments.filter((document) => canSeeDocument(scope, actorId, document, visibleAssetIds));
    const metrics = buildMetrics(visibleAssets, documents);
    const pendingActions = metrics.reduce((sum, metric) => sum + metric.attentionCount, 0);
    const standing = await this.families.membershipStanding(family.id, actorId);
    const findings = standing.role === 'OWNER' || standing.role === 'ADMIN' || standing.accessLevel >= 4
      ? await this.dashboard.openActionFindings(family.id)
      : [];
    return {
      summary: {
        family,
        memberCount,
        overallScore: storedReadiness(assessment),
        pendingActions,
        unreadNotifications,
        documentCount: documents.length,
      },
      tasks: [...findingTasks(findings), ...attentionTasks(visibleAssets, documents)],
      documents: [...documents]
        .sort((left, right) => (right.uploadedAt?.getTime() ?? 0) - (left.uploadedAt?.getTime() ?? 0))
        .slice(0, 5)
        .map((document) => ({
          id: document.id,
          fileName: document.fileName,
          documentType: document.documentType,
          uploadedAt: iso(document.uploadedAt),
          expiryDate: dateOnly(document.expiryDate),
          storageUrl: document.storageUrl,
          isSharedWithFamily: document.isSharedWithFamily ?? false,
        })),
    };
  }

  async summary(actorId: string): Promise<DashboardSummary> {
    const family = await this.families.currentFamily(actorId);
    const scope = await this.viewScope(family.id, actorId);
    const [memberCount, documentCount, unreadNotifications, metrics, assessment] = await Promise.all([
      this.dashboard.memberCount(family.id),
      this.visibleDocumentCount(family.id, scope, actorId),
      this.dashboard.unreadCount(family.id, actorId),
      this.metricsFor(family.id, scope, actorId),
      this.dashboard.assessment(family.id),
    ]);
    const pendingActions = metrics.reduce((sum, metric) => sum + metric.attentionCount, 0);
    const overallScore = storedReadiness(assessment);
    return {
      family,
      memberCount,
      overallScore,
      pendingActions,
      unreadNotifications,
      documentCount,
    };
  }

  async legacyRoles(actorId: string): Promise<LegacyRoles> {
    const family = await this.families.currentFamily(actorId);
    const [nominees, executors] = await Promise.all([
      this.dashboard.beneficiaries(family.id),
      this.dashboard.executors(family.id),
    ]);
    return {
      beneficiaries: nominees.map((nominee) => ({
        id: nominee.id,
        name: nominee.nomineeName?.trim() || nominee.nominee?.fullName || '',
        relationship: nominee.relationship ?? nominee.nominee?.relationship ?? null,
        assetName: nominee.asset.assetName,
        percentageShare: decimal(nominee.percentageShare),
      })),
      executors: executors.map((member) => ({
        id: member.id,
        fullName: member.fullName,
        relationship: member.relationship,
        isVerified: member.isVerified,
      })),
    };
  }

  async legacyStatus(actorId: string): Promise<LegacyStatus> {
    const family = await this.families.currentFamily(actorId);
    const scope = await this.viewScope(family.id, actorId);
    const [assessment, rule, nominees, executors, documents, contacts] = await Promise.all([
      this.dashboard.assessment(family.id),
      this.dashboard.legacyRule(family.id, actorId),
      this.dashboard.nomineeCount(family.id),
      this.dashboard.executorCount(family.id),
      this.visibleDocumentCount(family.id, scope, actorId),
      this.dashboard.emergencyContactCount(family.id),
    ]);
    const score = storedReadiness(assessment);
    const reviewedAt = latestDate(assessment?.calculatedAt, rule?.updatedAt);
    const safeguards: LegacySafeguard[] = [
      { id: 'readiness', label: score == null ? 'Readiness score' : `Readiness ${Math.round(score)}%`, met: score != null },
      { id: 'release', label: releaseLabel(rule?.status ?? null), met: rule?.status === 'ACTIVE' },
      { id: 'nominees', label: nominees === 0 ? 'Nominees' : `${nominees} nominee${nominees === 1 ? '' : 's'} assigned`, met: nominees > 0 },
      { id: 'executors', label: executors === 0 ? 'Executor' : `${executors} executor${executors === 1 ? '' : 's'} assigned`, met: executors > 0 },
      { id: 'documents', label: documents === 0 ? 'Documents' : `${documents} document${documents === 1 ? '' : 's'} filed`, met: documents > 0 },
      { id: 'contacts', label: contacts === 0 ? 'Emergency contact' : `${contacts} emergency contact${contacts === 1 ? '' : 's'}`, met: contacts > 0 },
    ];
    return { score, armed: rule?.status === 'ACTIVE', reviewedAt, safeguards };
  }

  async vaultMetrics(actorId: string): Promise<VaultMetric[]> {
    const family = await this.families.currentFamily(actorId);
    const scope = await this.viewScope(family.id, actorId);
    return this.metricsFor(family.id, scope, actorId);
  }

  async vaultSummary(actorId: string): Promise<VaultSummaryCounts> {
    const family = await this.families.currentFamily(actorId);
    const scope = await this.viewScope(family.id, actorId);
    const [assets, documents, members, assetShares, documentShares] = await Promise.all([
      this.assetsFor(family.id, actorId),
      this.documentsFor(family.id, actorId),
      this.dashboard.vaultMembers(family.id),
      this.dashboard.vaultAssetShares(family.id),
      this.dashboard.vaultDocumentShares(family.id),
    ]);
    const visibleAssets = assets.filter((asset) => canSeeAsset(scope, actorId, asset));
    const visibleAssetIds = new Set(visibleAssets.map((asset) => asset.id));
    const visibleDocuments = documents.filter((document) => canSeeDocument(scope, actorId, document, visibleAssetIds));
    const activeMemberUserIds = new Set(
      members
        .filter((member) => member.userId && member.user?.isDeleted !== true)
        .map((member) => member.userId as string),
    );
    const sharesByAsset = groupShares(assetShares.map((share) => [share.assetId, share.sharedWithUserId]));
    const sharesByDocument = groupShares(documentShares.map((share) => [share.documentId, share.sharedWithUserId]));
    const privateRecordIds: string[] = [];
    const sharedRecordIds: string[] = [];

    for (const asset of visibleAssets) {
      const ordinary = canSeeAsset({ ...scope, legacyAssetIds: new Set() }, actorId, asset);
      const shared = isCurrentlyShared({
        visibility: storedVisibility(asset.visibility),
        ownerUserId: asset.createdByUserId ?? null,
        shareUserIds: sharesByAsset.get(asset.id) ?? [],
        activeMemberUserIds,
        otherHouseholdMembers: members.filter((member) => member.userId !== (asset.createdByUserId ?? null)).length,
      });
      if (shared) sharedRecordIds.push(asset.id);
      else if (ordinary) privateRecordIds.push(asset.id);
    }

    for (const document of visibleDocuments) {
      if (document.assetId && visibleAssetIds.has(document.assetId)) continue;
      const ordinary = canSeeDocument({ ...scope, legacyDocumentIds: new Set() }, actorId, document, visibleAssetIds);
      const shared = isCurrentlyShared({
        visibility: storedVisibility(document.visibility),
        ownerUserId: document.createdByUserId ?? document.uploadedById,
        shareUserIds: sharesByDocument.get(document.id) ?? [],
        activeMemberUserIds,
        otherHouseholdMembers: members.filter((member) => member.userId !== (document.createdByUserId ?? document.uploadedById)).length,
      });
      if (shared) sharedRecordIds.push(document.id);
      else if (ordinary) privateRecordIds.push(document.id);
    }

    return {
      totalRecords: visibleAssets.length + visibleDocuments.filter((document) => !document.assetId || !visibleAssetIds.has(document.assetId)).length,
      privateCount: privateRecordIds.length,
      sharedCount: sharedRecordIds.length,
      documentCount: visibleDocuments.length,
      privateRecordIds,
      sharedRecordIds,
    };
  }

  private async assetsFor(familyId: string, actorId: string) {
    const [rows, ids] = await Promise.all([
      this.dashboard.vaultAssets(familyId),
      familyRepository.ownedRecordIds(actorId, familyId, 'financial_assets'),
    ]);
    const extra = await this.dashboard.vaultAssetsByIds(ids);
    return [...new Map([...rows, ...extra].map((asset) => [asset.id, asset])).values()];
  }

  private async documentsFor(familyId: string, actorId: string) {
    const [rows, ids] = await Promise.all([
      this.dashboard.vaultDocuments(familyId),
      familyRepository.ownedRecordIds(actorId, familyId, 'documents'),
    ]);
    const extra = await this.dashboard.vaultDocumentsByIds(ids);
    return [...new Map([...rows, ...extra].map((document) => [document.id, document])).values()];
  }

  private async homeDocumentsFor(familyId: string, actorId: string) {
    const [rows, ids] = await Promise.all([
      this.dashboard.homeDocuments(familyId),
      familyRepository.ownedRecordIds(actorId, familyId, 'documents'),
    ]);
    const extra = await this.dashboard.homeDocumentsByIds(ids);
    return [...new Map([...rows, ...extra].map((document) => [document.id, document])).values()];
  }

  private async viewScope(familyId: string, actorId: string): Promise<VaultView> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    const scope = await this.families.vaultScope(familyId, actorId, membership);
    return scope;
  }

  private async visibleDocumentCount(familyId: string, scope: VaultView, actorId: string): Promise<number> {
    const [assets, documents] = await Promise.all([
      this.assetsFor(familyId, actorId),
      this.documentsFor(familyId, actorId),
    ]);
    const visibleAssetIds = new Set(assets.filter((asset) => canSeeAsset(scope, actorId, asset)).map((asset) => asset.id));
    return documents.filter((document) => canSeeDocument(scope, actorId, document, visibleAssetIds)).length;
  }

  private async metricsFor(familyId: string, scope: VaultView, actorId: string): Promise<VaultMetric[]> {
    const [assets, documents] = await Promise.all([
      this.assetsFor(familyId, actorId),
      this.documentsFor(familyId, actorId),
    ]);
    const visibleAssets = assets.filter((asset) => canSeeAsset(scope, actorId, asset));
    const visibleAssetIds = new Set(visibleAssets.map((asset) => asset.id));
    return buildMetrics(visibleAssets, documents.filter((document) => canSeeDocument(scope, actorId, document, visibleAssetIds)));
  }

}

type VaultView = {
  legacyReleased: boolean;
  actorIsExecutor: boolean;
  documentShares: Set<string>;
  assetShares: Set<string>;
  legacyDocumentIds: Set<string>;
  legacyAssetIds: Set<string>;
};

function groupShares(rows: [string, string][]): Map<string, string[]> {
  const grouped = new Map<string, string[]>();
  for (const [recordId, userId] of rows) {
    const current = grouped.get(recordId) ?? [];
    current.push(userId);
    grouped.set(recordId, current);
  }
  return grouped;
}

function isCurrentlyShared(input: {
  visibility: 'PRIVATE' | 'SHARED' | 'HOUSEHOLD' | 'LEGACY';
  ownerUserId: string | null;
  shareUserIds: string[];
  activeMemberUserIds: Set<string>;
  otherHouseholdMembers: number;
}): boolean {
  if (input.visibility === 'HOUSEHOLD') return input.otherHouseholdMembers > 0;
  if (input.visibility !== 'SHARED') return false;
  return input.shareUserIds.some((userId) => userId !== input.ownerUserId && input.activeMemberUserIds.has(userId));
}

function canSeeAsset(scope: VaultView, actorId: string, asset: { id: string; familyAccessible: boolean | null; visibility?: 'PRIVATE' | 'SHARED' | 'HOUSEHOLD' | 'LEGACY'; createdByUserId?: string | null }): boolean {
  return canViewDocument({
    actorId,
    createdByUserId: asset.createdByUserId,
    visibility: storedVisibility(asset.visibility),
    sharedWithActor: scope.assetShares.has(asset.id),
    legacyReleased: scope.legacyReleased,
    actorIsExecutor: scope.actorIsExecutor,
    legacyGrant: scope.legacyAssetIds.has(asset.id),
  });
}

function canSeeDocument(
  scope: VaultView,
  actorId: string,
  document: { id?: string; assetId?: string | null; isSharedWithFamily: boolean | null; visibility?: 'PRIVATE' | 'SHARED' | 'HOUSEHOLD' | 'LEGACY'; uploadedById: string | null; createdByUserId?: string | null },
  visibleAssetIds: Set<string>,
): boolean {
  if (document.assetId && visibleAssetIds.has(document.assetId)) return true;
  return canViewDocument({
    actorId,
    createdByUserId: document.createdByUserId ?? document.uploadedById,
    visibility: storedVisibility(document.visibility),
    sharedWithActor: Boolean(document.id && scope.documentShares.has(document.id)),
    legacyReleased: scope.legacyReleased,
    actorIsExecutor: scope.actorIsExecutor,
    legacyGrant: Boolean(!document.assetId && document.id && scope.legacyDocumentIds.has(document.id)),
  });
}

function buildMetrics(
  assets: { id: string; assetType: string; estimatedValue: Parameters<typeof decimal>[0]; documentAvailable: boolean | null; assetStatus: string | null; renewalDate: Date | null; maturityDate: Date | null }[],
  documents: { assetId: string | null; documentType: string | null; expiryDate: Date | null; storageUrl: string }[],
): VaultMetric[] {
  return VAULT_GROUPS.map((group) => {
    const groupAssets = assets.filter((asset) => group.assets.includes(asset.assetType));
    const assetIds = new Set(groupAssets.map((asset) => asset.id));
    const groupDocuments = documents.filter((document) => group.documents.includes(document.documentType ?? 'OTHER') && (!document.assetId || !assetIds.has(document.assetId)));
    const valued = groupAssets.map((asset) => decimal(asset.estimatedValue)).filter((value): value is number => value != null);
    const assetAttention = groupAssets.filter((asset) => assetNeedsAttention(asset, assetHasFile(asset.id, documents))).length;
    const documentAttention = groupDocuments.filter((document) => documentNeedsAttention(document)).length;
    return {
      id: group.id,
      title: group.title,
      count: groupAssets.length + groupDocuments.length,
      assetCount: groupAssets.length,
      documentCount: groupDocuments.length,
      totalValue: valued.length === 0 ? null : round(valued.reduce((sum, value) => sum + value, 0)),
      attentionCount: assetAttention + documentAttention,
    };
  });
}

function findingTasks(
  findings: { id: string; title: string; finding: string; severity: 'HIGH' | 'MEDIUM' | 'LOW'; status: 'OPEN' | 'RESOLVED' }[],
): UpcomingTask[] {
  return findings
    .filter((finding) => finding.status === 'OPEN')
    .map((finding) => ({
      id: finding.id,
      source: 'finding',
      title: finding.title,
      detail: finding.finding,
      dueDate: null,
      severity: finding.severity,
      vaultGroupId: null,
      status: 'OPEN',
    }));
}

function attentionTasks(
  assets: { id: string; assetName: string; assetType: string; assetStatus: string | null; renewalDate: Date | null; maturityDate: Date | null; documentAvailable: boolean | null }[],
  documents: { id: string; fileName: string; documentType: string | null; assetId: string | null; storageUrl: string; expiryDate: Date | null }[],
): UpcomingTask[] {
  const assetIds = new Set(assets.map((asset) => asset.id));
  const tasks: UpcomingTask[] = [];
  for (const asset of assets) {
    const reason = assetAttentionDetail(asset, assetHasFile(asset.id, documents));
    if (!reason) continue;
    tasks.push({
      id: asset.id,
      source: 'asset',
      title: asset.assetName,
      detail: reason.detail,
      dueDate: reason.dueDate,
      severity: reason.severity,
      vaultGroupId: vaultGroupIdForAsset(asset.assetType),
    });
  }
  for (const document of documents) {
    if (document.assetId && assetIds.has(document.assetId)) continue;
    const reason = documentAttentionDetail(document);
    if (!reason) continue;
    tasks.push({
      id: document.id,
      source: 'asset',
      title: document.fileName,
      detail: reason.detail,
      dueDate: reason.dueDate,
      severity: reason.severity,
      vaultGroupId: vaultGroupIdForDocument(document.documentType),
    });
  }
  return tasks;
}

function releaseLabel(status: string | null): string {
  if (status === 'ACTIVE') return 'Sharing preferences saved';
  if (status === 'PAUSED') return 'Sharing preferences paused';
  if (status === 'DISABLED') return 'Sharing preferences off';
  return 'Release rule';
}

function latestDate(left: Date | null | undefined, right: Date | null | undefined): string | null {
  const dates = [left, right].filter((value): value is Date => value instanceof Date);
  if (dates.length === 0) return null;
  return new Date(Math.max(...dates.map((value) => value.getTime()))).toISOString();
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function vaultGroupIdForAsset(assetType: string): string {
  return VAULT_GROUPS.find((group) => group.assets.includes(assetType))?.id ?? 'other';
}

function vaultGroupIdForDocument(documentType: string | null): string {
  const type = documentType ?? 'OTHER';
  return VAULT_GROUPS.find((group) => group.documents.includes(type))?.id ?? 'other';
}

const VAULT_GROUPS: { id: string; title: string; assets: string[]; documents: string[] }[] = [
  { id: 'bank', title: 'Bank accounts', assets: ['BANK_ACCOUNT'], documents: ['BANKING'] },
  { id: 'insurance', title: 'Insurance', assets: ['INSURANCE'], documents: ['INSURANCE'] },
  { id: 'property', title: 'Loans & property', assets: ['LOAN', 'PROPERTY'], documents: ['PROPERTY'] },
  { id: 'vehicles', title: 'Vehicles', assets: [], documents: ['VEHICLE'] },
  { id: 'identity', title: 'Identity', assets: [], documents: ['IDENTITY'] },
  { id: 'legal', title: 'Legal', assets: [], documents: ['LEGAL'] },
  { id: 'medical', title: 'Medical', assets: [], documents: ['MEDICAL'] },
  { id: 'education', title: 'Education', assets: [], documents: ['EDUCATION'] },
  { id: 'keys', title: 'Keys & valuables', assets: ['EMERGENCY_INFO', 'GOLD'], documents: [] },
  { id: 'other', title: 'Other records', assets: ['INVESTMENT', 'DOCUMENT', 'OTHER'], documents: ['OTHER'] },
];

type AttentionDetail = {
  kind: 'document' | 'expiry' | 'insurance';
  detail: string;
  badge: string;
  dueDate: string | null;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
};

function assetHasFile(assetId: string, documents: { assetId: string | null; storageUrl: string }[]): boolean {
  return documents.some((document) => document.assetId === assetId && hasStoredFile(document.storageUrl));
}

function hasStoredFile(storageUrl: string | null | undefined): boolean {
  const value = storageUrl ?? '';
  return value.startsWith('local:') || value.startsWith('object:') || /^https?:\/\//i.test(value);
}

function documentNeedsAttention(document: { storageUrl: string; expiryDate: Date | null }): boolean {
  return documentAttentionDetail(document) !== null;
}

function documentAttentionDetail(document: { storageUrl: string; expiryDate: Date | null }): AttentionDetail | null {
  const hasFile = hasStoredFile(document.storageUrl);
  if (!hasFile) {
    return { kind: 'document', detail: 'File is missing', badge: 'No file', dueDate: null, severity: 'MEDIUM' };
  }
  if (document.expiryDate != null && daysUntil(document.expiryDate) <= 30) {
    const days = daysUntil(document.expiryDate);
    return {
      kind: 'expiry',
      detail: 'Document is expiring',
      badge: days < 0 ? 'Expired' : `${days} days`,
      dueDate: dateOnly(document.expiryDate),
      severity: days <= 14 ? 'HIGH' : 'MEDIUM',
    };
  }
  return null;
}

function assetNeedsAttention(asset: {
  assetStatus: string | null;
  renewalDate: Date | null;
  maturityDate: Date | null;
}, hasFile: boolean): boolean {
  return assetAttentionDetail(asset, hasFile) !== null;
}

function assetAttentionDetail(asset: {
  assetType?: string;
  assetStatus: string | null;
  renewalDate: Date | null;
  maturityDate: Date | null;
}, hasFile: boolean): AttentionDetail | null {
  if (!hasFile) {
    return { kind: 'document', detail: 'No document is filed', badge: 'No document', dueDate: null, severity: 'MEDIUM' };
  }
  if (asset.assetStatus === 'EXPIRED' || asset.assetStatus === 'INACTIVE') {
    return {
      kind: 'document',
      detail: 'This record is not active',
      badge: asset.assetStatus === 'EXPIRED' ? 'Expired' : 'Inactive',
      dueDate: null,
      severity: 'HIGH',
    };
  }
  if (asset.renewalDate && daysUntil(asset.renewalDate) <= 30) {
    const days = daysUntil(asset.renewalDate);
    return {
      kind: asset.assetType === 'INSURANCE' ? 'insurance' : 'expiry',
      detail: 'Renewal is due',
      badge: days < 0 ? 'Expired' : `${days} days`,
      dueDate: dateOnly(asset.renewalDate),
      severity: days <= 14 ? 'HIGH' : 'MEDIUM',
    };
  }
  if (asset.maturityDate && daysUntil(asset.maturityDate) <= 30) {
    const days = daysUntil(asset.maturityDate);
    return {
      kind: 'expiry',
      detail: 'Maturity date is approaching',
      badge: days < 0 ? 'Expired' : `${days} days`,
      dueDate: dateOnly(asset.maturityDate),
      severity: days <= 14 ? 'HIGH' : 'MEDIUM',
    };
  }
  return null;
}

function daysUntil(date: Date): number {
  const now = new Date();
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const end = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return Math.round((end - start) / 86_400_000);
}

function storedReadiness(assessment: { overallScore: unknown; partialScore?: unknown; assessmentComplete?: boolean | null } | null): number | null {
  if (!assessment) return null;
  if (assessment.assessmentComplete === false) return decimal(assessment.partialScore as Parameters<typeof decimal>[0]);
  return decimal(assessment.overallScore as Parameters<typeof decimal>[0]);
}
