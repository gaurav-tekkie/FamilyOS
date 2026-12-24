import { unlink } from 'node:fs/promises';
import { Prisma, type AssetNominee, type FinancialAsset } from '@prisma/client';
import { clean, dateOnly, decimal, iso, parseDate } from '../../utils/http.js';
import { documentRepository } from '../documents/documents.repository.js';
import { AppError } from '../../utils/app-error.js';
import type { MemberRepository } from '../family-members/member.repository.js';
import type { FamilyService } from '../families/family.service.js';
import { recordActivity } from '../notifications/activity.js';
import type { VaultScope } from '../families/family.service.js';
import { canCreateOwnDocument, canDeleteDocument, canEditDocument, canManageDocumentAccess, canViewDocument, sharesWithHousehold, storedVisibility, visibilityFromShareFlag, writableVisibility } from '../vault/permissions.js';
import { familyRepository } from '../families/index.js';
import type { AssetResponse, AssetWrite, NomineeResponse, NomineeWrite } from './assets.types.js';
import type { AssetListFilter, AssetRepository } from './assets.repository.js';
import { trustedDocumentFilePath, type StoredDocumentRef } from '../documents/trusted-storage.js';

export class AssetService {
  constructor(
    private readonly assets: AssetRepository,
    private readonly families: FamilyService,
    private readonly members: MemberRepository,
  ) {}

  async list(familyId: string, actorId: string, filter: AssetListFilter): Promise<AssetResponse[]> {
    await familyRepository.restoreOriginRecords(actorId, familyId);
    const scope = await this.scope(familyId, actorId);
    const rows = await this.assets.list(familyId, filter);
    const elsewhere = (await this.assets.findByIds(
      await familyRepository.ownedRecordIds(actorId, familyId, 'financial_assets', filter.includeDeleted === true),
      filter.includeDeleted === true,
    )).filter((asset) =>
      (!filter.assetType || asset.assetType === filter.assetType) && (!filter.assetStatus || asset.assetStatus === filter.assetStatus));
    const merged = [...new Map([...rows, ...elsewhere].map((asset) => [asset.id, asset])).values()];
    return this.present(merged.filter((asset) => canReadAsset(scope, actorId, asset)));
  }

  async create(familyId: string, actorId: string, input: AssetWrite): Promise<AssetResponse> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    if (!canCreateOwnDocument(Boolean(membership))) {
      throw new AppError(403, 'Forbidden', 'Join the household before adding a record');
    }
    const scope = await this.families.vaultScope(familyId, actorId, membership);
    this.assertCanWriteRecords(scope);
    await this.assertMember(familyId, input.ownerMemberId);
    if (!input.assetType || !input.assetName) {
      throw new AppError(400, 'Bad Request', 'Asset type and name are required');
    }
    const ownerMemberId = input.ownerMemberId ?? await this.creatorMemberId(familyId, actorId);
    if (ownerMemberId && !scope.memberIds.has(ownerMemberId) && !scope.canManageVault) {
      throw new AppError(403, 'Forbidden', 'You can only create records you own');
    }
    const visibility = writableVisibility(visibilityFromShareFlag(input.familyAccessible, input.visibility));
    const created = await this.assets.create({
      familyId,
      ownerMemberId,
      createdByUserId: actorId,
      assetType: input.assetType,
      assetName: input.assetName.trim(),
      institutionName: clean(input.institutionName),
      assetStatus: input.assetStatus ?? 'ACTIVE',
      estimatedValue: input.estimatedValue ?? null,
      maturityDate: parseDate(input.maturityDate),
      renewalDate: parseDate(input.renewalDate),
      documentAvailable: input.documentAvailable ?? false,
      familyAccessible: sharesWithHousehold(visibility),
      visibility,
      notes: clean(input.notes),
      policyNumber: clean(input.policyNumber),
      helpline: clean(input.helpline),
      isCritical: input.isCritical ?? false,
      isDeleted: false,
    });
    await familyRepository.stampOrigin('financial_assets', created.id);
    if (visibility === 'SHARED') await this.applyShares(familyId, created.id, input.sharedWithUserIds ?? [], input.sharedEditorIds);
    const [presented] = await this.present([created]);
    await recordActivity({
      familyId,
      actorId,
      title: 'Vault record added',
      message: `${created.assetName} was added.`,
      notificationType: 'DOCUMENT',
      relatedEntityType: 'asset',
      relatedEntityId: created.id,
      audience: presented.familyAccessible ? 'family' : 'actor',
    });
    return presented;
  }

  async get(familyId: string, assetId: string, actorId: string): Promise<AssetResponse> {
    const scope = await this.scope(familyId, actorId);
    const asset = await this.requireAsset(familyId, assetId, actorId);
    if (!canReadAsset(scope, actorId, asset)) {
      throw new AppError(404, 'Not Found', 'Asset not found');
    }
    const [presented] = await this.present([asset]);
    return presented;
  }

  async update(familyId: string, assetId: string, actorId: string, input: AssetWrite): Promise<AssetResponse> {
    const scope = await this.scope(familyId, actorId);
    this.assertCanWriteRecords(scope);
    const current = await this.requireAsset(familyId, assetId, actorId);
    if (!canReadAsset(scope, actorId, current)) throw new AppError(404, 'Not Found', 'Asset not found');
    const nextVisibility = input.visibility !== undefined || input.familyAccessible !== undefined
      ? writableVisibility(visibilityFromShareFlag(input.familyAccessible, input.visibility))
      : undefined;
    const sharingChanged = nextVisibility !== undefined && nextVisibility !== current.visibility;
    const sharesChanged = input.sharedWithUserIds !== undefined || input.sharedEditorIds !== undefined;
    const ownerChanged = input.ownerMemberId !== undefined && input.ownerMemberId !== current.ownerMemberId;
    if ((sharingChanged || sharesChanged || ownerChanged || input.lastReviewedAt !== undefined) && !canManageDocumentAccess(actorId, current.createdByUserId)) {
      throw new AppError(403, 'Forbidden', 'Only the person who created this record can change who can see it');
    }
    if (!canEditDocument(recordAccess(scope, actorId, current))) {
      throw new AppError(403, 'Forbidden', 'You can update records you created or that you can edit');
    }
    if (input.ownerMemberId !== undefined) {
      await this.assertMember(familyId, input.ownerMemberId);
    }
    const savedRow = await this.assets.update(current.id, {
      ownerMemberId: input.ownerMemberId,
      assetType: input.assetType,
      assetName: input.assetName?.trim(),
      institutionName: input.institutionName === undefined ? undefined : clean(input.institutionName),
      assetStatus: input.assetStatus,
      estimatedValue: input.estimatedValue,
      maturityDate: input.maturityDate === undefined ? undefined : parseDate(input.maturityDate),
      renewalDate: input.renewalDate === undefined ? undefined : parseDate(input.renewalDate),
      documentAvailable: input.documentAvailable,
      ...(nextVisibility ? { familyAccessible: sharesWithHousehold(nextVisibility), visibility: nextVisibility } : {}),
      notes: input.notes === undefined ? undefined : clean(input.notes),
      policyNumber: input.policyNumber === undefined ? undefined : clean(input.policyNumber),
      helpline: input.helpline === undefined ? undefined : clean(input.helpline),
      lastReviewedAt: sharingChanged ? new Date() : input.lastReviewedAt === undefined ? undefined : input.lastReviewedAt ? new Date(input.lastReviewedAt) : null,
      isCritical: input.isCritical,
      completenessPercentage: input.completenessPercentage,
      updatedAt: new Date(),
    });
    if (nextVisibility && nextVisibility !== 'SHARED') await this.assets.replaceShares(savedRow.id, []);
    if (nextVisibility === 'SHARED' || (current.visibility === 'SHARED' && sharesChanged && !sharingChanged)) {
      await this.applyShares(familyId, savedRow.id, input.sharedWithUserIds ?? [], input.sharedEditorIds);
    }
    if (sharingChanged && nextVisibility) {
      await documentRepository.shareForAsset(savedRow.id, nextVisibility);
      if (nextVisibility !== 'SHARED') await documentRepository.clearSharesForAsset(savedRow.id);
    }
    const [saved] = await this.present([savedRow]);
    await recordActivity({
      familyId,
      actorId,
      title: 'Vault record updated',
      message: `${saved.assetName} was updated.`,
      notificationType: 'DOCUMENT',
      relatedEntityType: 'asset',
      relatedEntityId: saved.id,
      audience: saved.familyAccessible ? 'family' : 'actor',
    });
    return saved;
  }

  async remove(familyId: string, assetId: string, actorId: string): Promise<void> {
    const scope = await this.scope(familyId, actorId);
    this.assertCanWriteRecords(scope);
    const asset = await this.requireAsset(familyId, assetId, actorId);
    this.assertCanDelete(actorId, asset.createdByUserId);
    await this.assets.archive(asset.id);
    await recordActivity({
      familyId,
      actorId,
      title: 'Vault record archived',
      message: `${asset.assetName} was archived.`,
      notificationType: 'DOCUMENT',
      relatedEntityType: 'asset',
      relatedEntityId: asset.id,
      audience: asset.familyAccessible ? 'family' : 'actor',
    });
  }

  async restore(familyId: string, assetId: string, actorId: string): Promise<AssetResponse> {
    const scope = await this.scope(familyId, actorId);
    this.assertCanWriteRecords(scope);
    const asset = await this.assets.findAny(familyId, assetId) ?? await this.assets.findOwned(assetId, actorId);
    if (asset) this.assertCanDelete(actorId, asset.createdByUserId);
    if (!asset?.isDeleted) throw new AppError(404, 'Not Found', 'Archived asset not found');
    const [saved] = await this.present([await this.assets.unarchive(asset.id)]);
    await recordActivity({
      familyId,
      actorId,
      title: 'Vault record restored',
      message: `${saved.assetName} was restored.`,
      notificationType: 'DOCUMENT',
      relatedEntityType: 'asset',
      relatedEntityId: saved.id,
      audience: saved.familyAccessible ? 'family' : 'actor',
    });
    return saved;
  }

  async purge(familyId: string, assetId: string, actorId: string): Promise<void> {
    const scope = await this.scope(familyId, actorId);
    this.assertCanWriteRecords(scope);
    const asset = await this.assets.findAny(familyId, assetId) ?? await this.assets.findOwned(assetId, actorId);
    if (asset) this.assertCanDelete(actorId, asset.createdByUserId);
    if (!asset) throw new AppError(404, 'Not Found', 'Asset not found');
    if (!asset.isDeleted) throw new AppError(400, 'Bad Request', 'Archive the record before deleting it');
    const storedFiles = await documentRepository.listByAsset(asset.id);
    try {
      await this.assets.destroy(asset.id);
    } catch {
      throw new AppError(400, 'Bad Request', 'This record could not be deleted');
    }
    await removeStoredFiles(storedFiles);
    await recordActivity({
      familyId,
      actorId,
      title: 'Vault record deleted',
      message: `${asset.assetName} was deleted.`,
      notificationType: 'DOCUMENT',
      relatedEntityType: 'asset',
      relatedEntityId: asset.id,
      audience: 'actor',
    });
  }

  async listNominees(familyId: string, assetId: string, actorId: string): Promise<NomineeResponse[]> {
    const scope = await this.scope(familyId, actorId);
    const asset = await this.requireAsset(familyId, assetId, actorId);
    if (!canReadAsset(scope, actorId, asset)) {
      throw new AppError(404, 'Not Found', 'Asset not found');
    }
    return (await this.assets.listNominees(assetId)).map(toNominee);
  }

  async addNominee(familyId: string, assetId: string, actorId: string, input: NomineeWrite): Promise<NomineeResponse> {
    await this.assertEditable(familyId, assetId, actorId);
    await this.assertMember(familyId, input.nomineeMemberId);
    await this.assertShareLimit(assetId, input.percentageShare);
    try {
      const nominee = toNominee(await this.assets.createNominee({
        assetId,
        nomineeMemberId: input.nomineeMemberId ?? null,
        nomineeName: clean(input.nomineeName),
        relationship: input.relationship ?? null,
        percentageShare: input.percentageShare ?? null,
      }));
      await recordActivity({
        familyId,
        actorId,
        title: 'Nominee added',
        message: `${nominee.nomineeName || 'A nominee'} was added.`,
        notificationType: 'ACCESS',
        relatedEntityType: 'asset',
        relatedEntityId: assetId,
      });
      return nominee;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError(409, 'Conflict', 'Nominee is already listed on this asset');
      }
      throw error;
    }
  }

  async updateNominee(familyId: string, assetId: string, nomineeId: string, actorId: string, input: NomineeWrite): Promise<NomineeResponse> {
    await this.assertEditable(familyId, assetId, actorId);
    const nominee = await this.requireNominee(assetId, nomineeId);
    if (input.nomineeMemberId !== undefined) {
      await this.assertMember(familyId, input.nomineeMemberId);
    }
    await this.assertShareLimit(assetId, input.percentageShare, nominee.id);
    try {
      const saved = toNominee(await this.assets.updateNominee(nominee.id, {
        nomineeMemberId: input.nomineeMemberId,
        nomineeName: input.nomineeName === undefined ? undefined : clean(input.nomineeName),
        relationship: input.relationship,
        percentageShare: input.percentageShare,
      }));
      await recordActivity({
        familyId,
        actorId,
        title: 'Nominee updated',
        message: `${saved.nomineeName || 'A nominee'} was updated.`,
        notificationType: 'ACCESS',
        relatedEntityType: 'asset',
        relatedEntityId: assetId,
      });
      return saved;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError(409, 'Conflict', 'Nominee is already listed on this asset');
      }
      throw error;
    }
  }

  async removeNominee(familyId: string, assetId: string, nomineeId: string, actorId: string): Promise<void> {
    await this.assertEditable(familyId, assetId, actorId);
    const nominee = await this.requireNominee(assetId, nomineeId);
    await this.assets.deleteNominee(nominee.id);
    await recordActivity({
      familyId,
      actorId,
      title: 'Nominee removed',
      message: `${nominee.nomineeName || 'A nominee'} was removed.`,
      notificationType: 'ACCESS',
      relatedEntityType: 'asset',
      relatedEntityId: assetId,
    });
  }

  private async assertShareLimit(assetId: string, share: number | null | undefined, exceptNomineeId?: string): Promise<void> {
    if (share == null) return;
    const nominees = await this.assets.listNominees(assetId);
    const used = nominees
      .filter((item) => item.id !== exceptNomineeId)
      .reduce((sum, item) => sum + (decimal(item.percentageShare) ?? 0), 0);
    if (used + share > 100) {
      throw new AppError(400, 'Bad Request', 'Nominee shares cannot add up to more than 100%');
    }
  }

  private async requireAsset(familyId: string, assetId: string, actorId: string): Promise<FinancialAsset> {
    const asset = await this.assets.findInFamily(familyId, assetId) ?? await this.ownedElsewhere(actorId, assetId);
    if (!asset) throw new AppError(404, 'Not Found', 'Asset not found');
    return asset;
  }

  private async ownedElsewhere(actorId: string, assetId: string): Promise<FinancialAsset | null> {
    const asset = await this.assets.findActive(assetId);
    if (!asset || asset.createdByUserId !== actorId) return null;
    return asset;
  }

  private async requireNominee(assetId: string, nomineeId: string): Promise<AssetNominee> {
    const nominee = await this.assets.findNominee(assetId, nomineeId);
    if (!nominee) throw new AppError(404, 'Not Found', 'Nominee not found');
    return nominee;
  }

  private assertCanDelete(actorId: string, createdByUserId: string | null): void {
    if (canDeleteDocument(actorId, createdByUserId)) return;
    throw new AppError(403, 'Forbidden', 'Only the person who created this record can delete it');
  }

  private async assertEditable(familyId: string, assetId: string, actorId: string): Promise<FinancialAsset> {
    const scope = await this.scope(familyId, actorId);
    this.assertCanWriteRecords(scope);
    const asset = await this.requireAsset(familyId, assetId, actorId);
    if (!canViewDocument(recordAccess(scope, actorId, asset))) throw new AppError(404, 'Not Found', 'Asset not found');
    if (!canEditDocument(recordAccess(scope, actorId, asset))) {
      throw new AppError(403, 'Forbidden', 'You can update records you created or that you can edit');
    }
    return asset;
  }

  private assertCanWriteRecords(scope: VaultScope): void {
    if (scope.canWriteRecords) return;
    throw new AppError(403, 'Forbidden', 'Viewers can read household records and cannot change them');
  }

  private async scope(familyId: string, actorId: string): Promise<VaultScope> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    return this.families.vaultScope(familyId, actorId, membership);
  }

  private async present(assets: FinancialAsset[]): Promise<AssetResponse[]> {
    const ids = [...new Set(assets.map((asset) => asset.createdByUserId).filter((id): id is string => Boolean(id)))];
    const [names, shares] = await Promise.all([
      this.assets.creatorNames(ids),
      this.assets.sharesFor(assets.map((asset) => asset.id)),
    ]);
    const nameById = new Map(names.map((user) => [user.id, user.fullName]));
    return assets.map((asset) => toAsset(
      asset,
      asset.createdByUserId ? nameById.get(asset.createdByUserId) ?? null : null,
      shares.filter((share) => share.assetId === asset.id).map((share) => ({ userId: share.sharedWithUserId, canEdit: share.canEdit })),
    ));
  }

  private async applyShares(familyId: string, assetId: string, userIds: string[], editorIds: string[] | undefined): Promise<void> {
    const members = await familyRepository.listMemberships(familyId);
    const allowed = new Set(members.map((member) => member.userId));
    const unique = [...new Set(userIds)];
    if (unique.length === 0) throw new AppError(400, 'Bad Request', 'Choose who can see this record');
    if (unique.some((userId) => !allowed.has(userId))) throw new AppError(400, 'Bad Request', 'Share only with people in this household');
    const editors = new Set(editorIds ?? unique);
    await this.assets.replaceShares(assetId, unique.map((userId) => ({ userId, canEdit: editors.has(userId) })));
  }

  private async creatorMemberId(familyId: string, actorId: string): Promise<string | null> {
    const members = await this.members.listByFamily(familyId, false);
    const mine = members.filter((member) => member.userId === actorId);
    return (mine.find((member) => member.relationship === 'SELF') ?? mine[0])?.id ?? null;
  }

  private async assertMember(familyId: string, memberId: string | null | undefined): Promise<void> {
    if (!memberId) return;
    const member = await this.members.findActiveById(familyId, memberId);
    if (!member) throw new AppError(400, 'Bad Request', 'Member must be an active member of this family');
  }
}

async function removeStoredFiles(documents: StoredDocumentRef[]): Promise<void> {
  await Promise.all(documents.map(async (document) => {
    const full = trustedDocumentFilePath(document);
    if (!full) return;
    await unlink(full).catch(() => undefined);
  }));
}

function canReadAsset(scope: VaultScope, actorId: string, asset: FinancialAsset): boolean {
  return canViewDocument(recordAccess(scope, actorId, asset));
}

function recordAccess(scope: VaultScope, actorId: string, asset: FinancialAsset) {
  return {
    actorId,
    createdByUserId: asset.createdByUserId,
    visibility: storedVisibility(asset.visibility),
    sharedWithActor: scope.assetShares.has(asset.id),
    sharedEditor: scope.assetEditors.has(asset.id),
    householdEditor: scope.canManageVault && scope.canWriteRecords,
    legacyReleased: scope.legacyReleased,
    actorIsExecutor: scope.actorIsExecutor,
    legacyGrant: scope.legacyAssetIds.has(asset.id),
  };
}

function toAsset(asset: FinancialAsset, createdByName: string | null = null, sharedWith: { userId: string; canEdit: boolean }[] = []): AssetResponse {
  return {
    id: asset.id,
    familyId: asset.familyId,
    ownerMemberId: asset.ownerMemberId,
    createdByUserId: asset.createdByUserId,
    createdByName,
    assetType: asset.assetType,
    assetName: asset.assetName,
    institutionName: asset.institutionName,
    assetStatus: asset.assetStatus,
    estimatedValue: decimal(asset.estimatedValue),
    maturityDate: dateOnly(asset.maturityDate),
    renewalDate: dateOnly(asset.renewalDate),
    documentAvailable: asset.documentAvailable ?? false,
    familyAccessible: asset.visibility === 'HOUSEHOLD',
    visibility: storedVisibility(asset.visibility),
    sharedWith,
    notes: asset.notes,
    policyNumber: asset.policyNumber,
    helpline: asset.helpline,
    lastReviewedAt: iso(asset.lastReviewedAt),
    isDeleted: asset.isDeleted ?? false,
    isCritical: asset.isCritical ?? false,
    completenessPercentage: decimal(asset.completenessPercentage),
    createdAt: iso(asset.createdAt),
    updatedAt: iso(asset.updatedAt),
  };
}

function toNominee(nominee: AssetNominee): NomineeResponse {
  return {
    id: nominee.id,
    assetId: nominee.assetId,
    nomineeMemberId: nominee.nomineeMemberId,
    nomineeName: nominee.nomineeName,
    relationship: nominee.relationship,
    percentageShare: decimal(nominee.percentageShare),
    createdAt: iso(nominee.createdAt),
    updatedAt: iso(nominee.updatedAt),
  };
}
