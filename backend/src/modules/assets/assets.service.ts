import { Prisma, type AssetNominee, type FinancialAsset } from '@prisma/client';
import { clean, dateOnly, decimal, iso, parseDate } from '../../utils/http.js';
import { AppError } from '../../utils/app-error.js';
import type { MemberRepository } from '../family-members/member.repository.js';
import type { FamilyService } from '../families/family.service.js';
import type { AssetResponse, AssetWrite, NomineeResponse, NomineeWrite } from './assets.types.js';
import type { AssetListFilter, AssetRepository } from './assets.repository.js';

export class AssetService {
  constructor(
    private readonly assets: AssetRepository,
    private readonly families: FamilyService,
    private readonly members: MemberRepository,
  ) {}

  async list(familyId: string, actorId: string, filter: AssetListFilter): Promise<AssetResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    return (await this.assets.list(familyId, filter)).map(toAsset);
  }

  async create(familyId: string, actorId: string, input: AssetWrite): Promise<AssetResponse> {
    await this.families.authorizeManager(familyId, actorId);
    await this.assertMember(familyId, input.ownerMemberId);
    if (!input.assetType || !input.assetName) {
      throw new AppError(400, 'Bad Request', 'Asset type and name are required');
    }
    return toAsset(await this.assets.create({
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
  }

  async get(familyId: string, assetId: string, actorId: string): Promise<AssetResponse> {
    await this.families.authorizeMember(familyId, actorId);
    return toAsset(await this.requireAsset(familyId, assetId));
  }

  async update(familyId: string, assetId: string, actorId: string, input: AssetWrite): Promise<AssetResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const current = await this.requireAsset(familyId, assetId);
    if (input.ownerMemberId !== undefined) {
      await this.assertMember(familyId, input.ownerMemberId);
    }
    return toAsset(await this.assets.update(current.id, {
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
  }

  async remove(familyId: string, assetId: string, actorId: string): Promise<void> {
    await this.families.authorizeManager(familyId, actorId);
    const asset = await this.requireAsset(familyId, assetId);
    await this.assets.update(asset.id, { isDeleted: true, updatedAt: new Date() });
  }

  async restore(familyId: string, assetId: string, actorId: string): Promise<AssetResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const asset = await this.assets.findAny(familyId, assetId);
    if (!asset?.isDeleted) throw new AppError(404, 'Not Found', 'Archived asset not found');
    return toAsset(await this.assets.update(asset.id, { isDeleted: false, updatedAt: new Date() }));
  }

  async purge(familyId: string, assetId: string, actorId: string): Promise<void> {
    await this.families.authorizeManager(familyId, actorId);
    const asset = await this.assets.findAny(familyId, assetId);
    if (!asset) throw new AppError(404, 'Not Found', 'Asset not found');
    if (!asset.isDeleted) throw new AppError(400, 'Bad Request', 'Archive the record before deleting it');
    try {
      await this.assets.destroy(asset.id);
    } catch {
      throw new AppError(400, 'Bad Request', 'This record could not be deleted');
    }
  }

  async listNominees(familyId: string, assetId: string, actorId: string): Promise<NomineeResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    await this.requireAsset(familyId, assetId);
    return (await this.assets.listNominees(assetId)).map(toNominee);
  }

  async addNominee(familyId: string, assetId: string, actorId: string, input: NomineeWrite): Promise<NomineeResponse> {
    await this.families.authorizeManager(familyId, actorId);
    await this.requireAsset(familyId, assetId);
    await this.assertMember(familyId, input.nomineeMemberId);
    await this.assertShareLimit(assetId, input.percentageShare);
    try {
      return toNominee(await this.assets.createNominee({
        assetId,
        nomineeMemberId: input.nomineeMemberId ?? null,
        nomineeName: clean(input.nomineeName),
        relationship: input.relationship ?? null,
        percentageShare: input.percentageShare ?? null,
      }));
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
      return toNominee(await this.assets.updateNominee(nominee.id, {
        nomineeMemberId: input.nomineeMemberId,
        nomineeName: input.nomineeName === undefined ? undefined : clean(input.nomineeName),
        relationship: input.relationship,
        percentageShare: input.percentageShare,
      }));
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

  private async assertMember(familyId: string, memberId: string | null | undefined): Promise<void> {
    if (!memberId) return;
    const member = await this.members.findActiveById(familyId, memberId);
    if (!member) throw new AppError(400, 'Bad Request', 'Member must be an active member of this family');
  }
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
