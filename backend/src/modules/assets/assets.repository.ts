import type { AssetNominee, AssetStatus, AssetType, FinancialAsset, Prisma, PrismaClient, RecordVisibility, RelationshipType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const active = { OR: [{ isDeleted: false }, { isDeleted: null }] };

export type AssetListFilter = {
  includeDeleted?: boolean;
  assetType?: AssetType;
  assetStatus?: AssetStatus;
};

export class AssetRepository {
  constructor(private readonly db: PrismaClient) {}

  list(familyId: string, filter: AssetListFilter): Promise<FinancialAsset[]> {
    return this.db.financialAsset.findMany({
      where: {
        familyId,
        ...(filter.includeDeleted ? {} : active),
        ...(filter.assetType ? { assetType: filter.assetType } : {}),
        ...(filter.assetStatus ? { assetStatus: filter.assetStatus } : {}),
      },
      orderBy: { assetName: 'asc' },
    });
  }

  findByIds(ids: string[], includeDeleted = false): Promise<FinancialAsset[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.db.financialAsset.findMany({ where: { id: { in: ids }, ...(includeDeleted ? {} : active) } });
  }

  findOwned(assetId: string, userId: string): Promise<FinancialAsset | null> {
    return this.db.financialAsset.findFirst({ where: { id: assetId, createdByUserId: userId } });
  }

  findActive(assetId: string): Promise<FinancialAsset | null> {
    return this.db.financialAsset.findFirst({ where: { id: assetId, ...active } });
  }

  findInFamily(familyId: string, assetId: string): Promise<FinancialAsset | null> {
    return this.db.financialAsset.findFirst({ where: { id: assetId, familyId, ...active } });
  }

  findAny(familyId: string, assetId: string): Promise<FinancialAsset | null> {
    return this.db.financialAsset.findFirst({ where: { id: assetId, familyId } });
  }

  create(data: Prisma.FinancialAssetUncheckedCreateInput): Promise<FinancialAsset> {
    return this.db.financialAsset.create({ data });
  }

  update(id: string, data: Prisma.FinancialAssetUncheckedUpdateInput): Promise<FinancialAsset> {
    return this.db.financialAsset.update({ where: { id }, data });
  }

  replaceShares(assetId: string, grants: { userId: string; canEdit: boolean }[]): Promise<unknown> {
    return this.db.$transaction([
      this.db.assetShare.deleteMany({ where: { assetId } }),
      ...(grants.length === 0 ? [] : [this.db.assetShare.createMany({
        data: grants.map((grant) => ({ assetId, sharedWithUserId: grant.userId, canEdit: grant.canEdit })),
      })]),
    ]);
  }

  sharesFor(assetIds: string[]): Promise<{ assetId: string; sharedWithUserId: string; canEdit: boolean }[]> {
    if (assetIds.length === 0) return Promise.resolve([]);
    return this.db.assetShare.findMany({
      where: { assetId: { in: assetIds } },
      select: { assetId: true, sharedWithUserId: true, canEdit: true },
    });
  }

  creatorNames(userIds: string[]): Promise<{ id: string; fullName: string }[]> {
    if (userIds.length === 0) return Promise.resolve([]);
    return this.db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, fullName: true } });
  }

  archive(id: string): Promise<void> {
    const now = new Date();
    return this.db.$transaction([
      this.db.financialAsset.update({ where: { id }, data: { isDeleted: true, archivedAt: now, updatedAt: now } }),
      this.db.document.updateMany({ where: { assetId: id, ...active }, data: { isDeleted: true, archivedAt: now } }),
    ]).then(() => undefined);
  }

  unarchive(id: string): Promise<FinancialAsset> {
    const now = new Date();
    return this.db.$transaction([
      this.db.document.updateMany({ where: { assetId: id, isDeleted: true }, data: { isDeleted: false, archivedAt: null } }),
      this.db.financialAsset.update({ where: { id }, data: { isDeleted: false, archivedAt: null, updatedAt: now } }),
    ]).then(([, asset]) => asset);
  }

  destroy(id: string): Promise<FinancialAsset> {
    return this.db.$transaction([
      this.db.document.deleteMany({ where: { assetId: id } }),
      this.db.financialAsset.delete({ where: { id } }),
    ]).then(([, asset]) => asset);
  }

  listNominees(assetId: string): Promise<AssetNominee[]> {
    return this.db.assetNominee.findMany({ where: { assetId }, orderBy: { createdAt: 'asc' } });
  }

  findNominee(assetId: string, nomineeId: string): Promise<AssetNominee | null> {
    return this.db.assetNominee.findFirst({ where: { id: nomineeId, assetId } });
  }

  createNominee(data: {
    assetId: string;
    nomineeMemberId: string | null;
    nomineeName: string | null;
    relationship: RelationshipType | null;
    percentageShare: number | null;
  }): Promise<AssetNominee> {
    return this.db.assetNominee.create({ data });
  }

  updateNominee(id: string, data: Prisma.AssetNomineeUncheckedUpdateInput): Promise<AssetNominee> {
    return this.db.assetNominee.update({ where: { id }, data: { ...data, updatedAt: new Date() } });
  }

  deleteNominee(id: string): Promise<AssetNominee> {
    return this.db.assetNominee.delete({ where: { id } });
  }
}

export const assetRepository = new AssetRepository(prisma);
