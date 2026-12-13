import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { Prisma, type AssetNominee, type FamilyRole, type FinancialAsset } from '@prisma/client';
import { clean, dateOnly, decimal, iso, parseDate } from '../../utils/http.js';
import { documentRepository } from '../documents/documents.repository.js';
import { AppError } from '../../utils/app-error.js';
import type { MemberRepository } from '../family-members/member.repository.js';
import type { FamilyService } from '../families/family.service.js';
import { recordActivity } from '../notifications/activity.js';
import type { AssetResponse, AssetWrite, NomineeResponse, NomineeWrite } from './assets.types.js';
import type { AssetListFilter, AssetRepository } from './assets.repository.js';

export class AssetService {
  constructor(
    private readonly assets: AssetRepository,
    private readonly families: FamilyService,
    private readonly members: MemberRepository,
  ) {}

  async list(familyId: string, actorId: string, filter: AssetListFilter): Promise<AssetResponse[]> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    const owned = await this.ownedMemberIds(familyId, actorId);
    const rows = await this.assets.list(familyId, filter);
    return rows.filter((asset) => canReadAsset(membership.role, asset, owned)).map(toAsset);
  }

  async create(familyId: string, actorId: string, input: AssetWrite): Promise<AssetResponse> {
    await this.families.authorizeManager(familyId, actorId);
    await this.assertMember(familyId, input.ownerMemberId);
    if (!input.assetType || !input.assetName) {
      throw new AppError(400, 'Bad Request', 'Asset type and name are required');
    }
    const created = toAsset(await this.assets.create({
      familyId,
      ownerMemberId: input.ownerMemberId ?? null,
      assetType: input.assetType,
      assetName: input.assetName.trim(),
      institutionName: clean(input.institutionName),
      assetStatus: input.assetStatus ?? 'ACTIVE',
      estimatedValue: input.estimatedValue ?? null,
      maturityDate: parseDate(input.maturityDate),
      renewalDate: parseDate(input.renewalDate),
      documentAvailable: input.documentAvailable ?? false,
      familyAccessible: input.familyAccessible ?? false,
      notes: clean(input.notes),
      isCritical: input.isCritical ?? false,
      isDeleted: false,
    }));
    await recordActivity({
      familyId,
      actorId,
      title: 'Vault record added',
      message: `${created.assetName} was added.`,
      notificationType: 'DOCUMENT',
      relatedEntityType: 'asset',
      relatedEntityId: created.id,
      audience: created.familyAccessible ? 'family' : 'actor',
    });
    return created;
  }

  async get(familyId: string, assetId: string, actorId: string): Promise<AssetResponse> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    const asset = await this.requireAsset(familyId, assetId);
    if (!canReadAsset(membership.role, asset, await this.ownedMemberIds(familyId, actorId))) {
      throw new AppError(404, 'Not Found', 'Asset not found');
    }
    return toAsset(asset);
  }

  async update(familyId: string, assetId: string, actorId: string, input: AssetWrite): Promise<AssetResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const current = await this.requireAsset(familyId, assetId);
    if (input.ownerMemberId !== undefined) {
      await this.assertMember(familyId, input.ownerMemberId);
    }
    const saved = toAsset(await this.assets.update(current.id, {
      ownerMemberId: input.ownerMemberId,
      assetType: input.assetType,
      assetName: input.assetName?.trim(),
      institutionName: input.institutionName === undefined ? undefined : clean(input.institutionName),
      assetStatus: input.assetStatus,
      estimatedValue: input.estimatedValue,
      maturityDate: input.maturityDate === undefined ? undefined : parseDate(input.maturityDate),
      renewalDate: input.renewalDate === undefined ? undefined : parseDate(input.renewalDate),
      documentAvailable: input.documentAvailable,
      familyAccessible: input.familyAccessible,
      notes: input.notes === undefined ? undefined : clean(input.notes),
      lastReviewedAt: input.lastReviewedAt === undefined ? undefined : input.lastReviewedAt ? new Date(input.lastReviewedAt) : null,
      isCritical: input.isCritical,
      completenessPercentage: input.completenessPercentage,
      updatedAt: new Date(),
    }));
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
    await this.families.authorizeManager(familyId, actorId);
    const asset = await this.requireAsset(familyId, assetId);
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
    await this.families.authorizeManager(familyId, actorId);
    const asset = await this.assets.findAny(familyId, assetId);
    if (!asset?.isDeleted) throw new AppError(404, 'Not Found', 'Archived asset not found');
    const saved = toAsset(await this.assets.unarchive(asset.id));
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
    await this.families.authorizeManager(familyId, actorId);
    const asset = await this.assets.findAny(familyId, assetId);
    if (!asset) throw new AppError(404, 'Not Found', 'Asset not found');
    if (!asset.isDeleted) throw new AppError(400, 'Bad Request', 'Archive the record before deleting it');
    const storedFiles = await documentRepository.storageUrlsForAsset(asset.id);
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
    const membership = await this.families.authorizeMember(familyId, actorId);
    const asset = await this.requireAsset(familyId, assetId);
    if (!canReadAsset(membership.role, asset, await this.ownedMemberIds(familyId, actorId))) {
      throw new AppError(404, 'Not Found', 'Asset not found');
    }
    return (await this.assets.listNominees(assetId)).map(toNominee);
  }

  async addNominee(familyId: string, assetId: string, actorId: string, input: NomineeWrite): Promise<NomineeResponse> {
    await this.families.authorizeManager(familyId, actorId);
    await this.requireAsset(familyId, assetId);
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
    await this.families.authorizeManager(familyId, actorId);
    await this.requireAsset(familyId, assetId);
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
    await this.families.authorizeManager(familyId, actorId);
    await this.requireAsset(familyId, assetId);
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

  private async requireAsset(familyId: string, assetId: string): Promise<FinancialAsset> {
    const asset = await this.assets.findInFamily(familyId, assetId);
    if (!asset) throw new AppError(404, 'Not Found', 'Asset not found');
    return asset;
  }

  private async requireNominee(assetId: string, nomineeId: string): Promise<AssetNominee> {
    const nominee = await this.assets.findNominee(assetId, nomineeId);
    if (!nominee) throw new AppError(404, 'Not Found', 'Nominee not found');
    return nominee;
  }

  private async ownedMemberIds(familyId: string, actorId: string): Promise<Set<string>> {
    const members = await this.members.listByFamily(familyId, false);
    return new Set(members.filter((member) => member.userId === actorId).map((member) => member.id));
  }

  private async assertMember(familyId: string, memberId: string | null | undefined): Promise<void> {
    if (!memberId) return;
    const member = await this.members.findActiveById(familyId, memberId);
    if (!member) throw new AppError(400, 'Bad Request', 'Member must be an active member of this family');
  }
}

const managers = new Set<FamilyRole>(['OWNER', 'ADMIN']);
const uploadRoot = path.resolve(process.cwd(), 'data', 'uploads');

async function removeStoredFiles(storageUrls: string[]): Promise<void> {
  await Promise.all(storageUrls.map(async (storageUrl) => {
    if (!storageUrl.startsWith('local:')) return;
    const full = path.resolve(uploadRoot, storageUrl.slice('local:'.length));
    const fromRoot = path.relative(uploadRoot, full);
    if (fromRoot.startsWith('..') || path.isAbsolute(fromRoot)) return;
    await unlink(full).catch(() => undefined);
  }));
}

function canReadAsset(role: FamilyRole, asset: { familyAccessible: boolean | null; ownerMemberId: string | null }, ownedMemberIds: Set<string>): boolean {
  if (managers.has(role)) return true;
  if (asset.familyAccessible) return true;
  return Boolean(asset.ownerMemberId && ownedMemberIds.has(asset.ownerMemberId));
}

function toAsset(asset: FinancialAsset): AssetResponse {
  return {
    id: asset.id,
    familyId: asset.familyId,
    ownerMemberId: asset.ownerMemberId,
    assetType: asset.assetType,
    assetName: asset.assetName,
    institutionName: asset.institutionName,
    assetStatus: asset.assetStatus,
    estimatedValue: decimal(asset.estimatedValue),
    maturityDate: dateOnly(asset.maturityDate),
    renewalDate: dateOnly(asset.renewalDate),
    documentAvailable: asset.documentAvailable ?? false,
    familyAccessible: asset.familyAccessible ?? false,
    notes: asset.notes,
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
