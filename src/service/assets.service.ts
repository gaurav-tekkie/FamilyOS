import { Prisma, type AssetNominee, type FinancialAsset } from '@prisma/client';
import { clean, dateOnly, decimal, iso, parseDate } from '../controller/request.js';
import type { AssetResponse, AssetWrite, NomineeResponse, NomineeWrite } from '../dto/assets.dto.js';
import { AppError } from '../exception/app-error.js';
import { AssetRepository, type AssetListFilter } from '../repository/assets.repository.js';
import { MemberRepository } from '../repository/members.repository.js';
import { FamilyService } from './families.service.js';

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
    await this.assertOwner(familyId, input.ownerMemberId);
    if (!input.assetType || !input.assetName) {
      throw new AppError(400, 'Bad Request', 'Asset type and name are required');
    }
    const asset = await this.assets.create({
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
    });
    return toAsset(asset);
  }

  async get(familyId: string, assetId: string, actorId: string): Promise<AssetResponse> {
    await this.families.authorizeMember(familyId, actorId);
    return toAsset(await this.requireAsset(familyId, assetId));
  }

  async update(familyId: string, assetId: string, actorId: string, input: AssetWrite): Promise<AssetResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const current = await this.requireAsset(familyId, assetId);
    if (input.ownerMemberId !== undefined) {
      await this.assertOwner(familyId, input.ownerMemberId);
    }
    const asset = await this.assets.update(current.id, {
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
    });
    return toAsset(asset);
  }

  async remove(familyId: string, assetId: string, actorId: string): Promise<void> {
    await this.families.authorizeManager(familyId, actorId);
    const asset = await this.requireAsset(familyId, assetId);
    await this.assets.update(asset.id, { isDeleted: true, updatedAt: new Date() });
  }

  async listNominees(familyId: string, assetId: string, actorId: string): Promise<NomineeResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    await this.requireAsset(familyId, assetId);
    return (await this.assets.listNominees(assetId)).map(toNominee);
  }

  async addNominee(familyId: string, assetId: string, actorId: string, input: NomineeWrite): Promise<NomineeResponse> {
    await this.families.authorizeManager(familyId, actorId);
    await this.requireAsset(familyId, assetId);
    await this.assertOwner(familyId, input.nomineeMemberId);
    try {
      const nominee = await this.assets.createNominee({
        assetId,
        nomineeMemberId: input.nomineeMemberId ?? null,
        nomineeName: clean(input.nomineeName),
        relationship: input.relationship ?? null,
        percentageShare: input.percentageShare ?? null,
      });
      return toNominee(nominee);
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
      await this.assertOwner(familyId, input.nomineeMemberId);
    }
    try {
      const updated = await this.assets.updateNominee(nominee.id, {
        nomineeMemberId: input.nomineeMemberId,
        nomineeName: input.nomineeName === undefined ? undefined : clean(input.nomineeName),
        relationship: input.relationship,
        percentageShare: input.percentageShare,
      });
      return toNominee(updated);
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

  private async requireAsset(familyId: string, assetId: string): Promise<FinancialAsset> {
    const asset = await this.assets.findInFamily(familyId, assetId);
    if (!asset) {
      throw new AppError(404, 'Not Found', 'Asset not found');
    }
    return asset;
  }

  private async requireNominee(assetId: string, nomineeId: string): Promise<AssetNominee> {
    const nominee = await this.assets.findNominee(assetId, nomineeId);
    if (!nominee) {
      throw new AppError(404, 'Not Found', 'Nominee not found');
    }
    return nominee;
  }

  private async assertOwner(familyId: string, memberId: string | null | undefined): Promise<void> {
    if (!memberId) {
      return;
    }
    const member = await this.members.findActiveById(memberId);
    if (!member || member.familyId !== familyId) {
      throw new AppError(400, 'Bad Request', 'Owner must be an active member of this family');
    }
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
