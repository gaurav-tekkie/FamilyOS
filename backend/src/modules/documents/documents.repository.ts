import type { Document, DocumentCategory, Prisma, PrismaClient, RecordVisibility } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const active = { OR: [{ isDeleted: false }, { isDeleted: null }] };
const liveParent = { OR: [{ assetId: null }, { asset: active }] };

export class DocumentRepository {
  constructor(private readonly db: PrismaClient) {}

  list(familyId: string, includeDeleted: boolean, documentType?: DocumentCategory): Promise<Document[]> {
    return this.db.document.findMany({
      where: { familyId, ...(includeDeleted ? {} : { AND: [active, liveParent] }), ...(documentType ? { documentType } : {}) },
      orderBy: { uploadedAt: 'desc' },
    });
  }

  findByIds(ids: string[], includeDeleted = false): Promise<Document[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.db.document.findMany({ where: { id: { in: ids }, ...(includeDeleted ? {} : active) } });
  }

  findOwned(documentId: string, userId: string): Promise<Document | null> {
    return this.db.document.findFirst({ where: { id: documentId, createdByUserId: userId } });
  }

  findActive(documentId: string): Promise<Document | null> {
    return this.db.document.findFirst({ where: { id: documentId, ...active } });
  }

  findInFamily(familyId: string, documentId: string): Promise<Document | null> {
    return this.db.document.findFirst({ where: { id: documentId, familyId, ...active } });
  }

  findAny(familyId: string, documentId: string): Promise<Document | null> {
    return this.db.document.findFirst({ where: { id: documentId, familyId } });
  }

  create(data: Prisma.DocumentUncheckedCreateInput): Promise<Document> {
    return this.db.document.create({ data });
  }

  update(id: string, data: Prisma.DocumentUncheckedUpdateInput): Promise<Document> {
    return this.db.document.update({ where: { id }, data });
  }

  shareForAsset(assetId: string, visibility: RecordVisibility): Promise<unknown> {
    return this.db.document.updateMany({
      where: { assetId, ...active },
      data: { visibility, isSharedWithFamily: visibility === 'HOUSEHOLD' },
    });
  }

  replaceShares(documentId: string, grants: { userId: string; canEdit: boolean }[]): Promise<unknown> {
    return this.db.$transaction([
      this.db.documentShare.deleteMany({ where: { documentId } }),
      ...(grants.length === 0 ? [] : [this.db.documentShare.createMany({
        data: grants.map((grant) => ({ documentId, sharedWithUserId: grant.userId, canEdit: grant.canEdit })),
      })]),
    ]);
  }

  clearSharesForAsset(assetId: string): Promise<unknown> {
    return this.db.documentShare.deleteMany({ where: { document: { assetId } } });
  }

  sharesFor(documentIds: string[]): Promise<{ documentId: string; sharedWithUserId: string; canEdit: boolean }[]> {
    if (documentIds.length === 0) return Promise.resolve([]);
    return this.db.documentShare.findMany({
      where: { documentId: { in: documentIds } },
      select: { documentId: true, sharedWithUserId: true, canEdit: true },
    });
  }

  creatorNames(userIds: string[]): Promise<{ id: string; fullName: string }[]> {
    if (userIds.length === 0) return Promise.resolve([]);
    return this.db.user.findMany({ where: { id: { in: userIds } }, select: { id: true, fullName: true } });
  }

  destroy(id: string): Promise<Document> {
    return this.db.document.delete({ where: { id } });
  }

  listByAsset(assetId: string): Promise<Pick<Document, 'id' | 'familyId' | 'originFamilyId' | 'isDeleted' | 'storageUrl'>[]> {
    return this.db.document.findMany({
      where: { assetId },
      select: { id: true, familyId: true, originFamilyId: true, isDeleted: true, storageUrl: true },
    });
  }

  storageUrlsForAsset(assetId: string): Promise<string[]> {
    return this.db.document.findMany({ where: { assetId }, select: { storageUrl: true } }).then((rows) => rows.map((row) => row.storageUrl));
  }
}

export const documentRepository = new DocumentRepository(prisma);
