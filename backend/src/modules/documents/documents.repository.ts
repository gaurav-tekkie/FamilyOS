import type { Document, DocumentCategory, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const active = { OR: [{ isDeleted: false }, { isDeleted: null }] };

export class DocumentRepository {
  constructor(private readonly db: PrismaClient) {}

  list(familyId: string, includeDeleted: boolean, documentType?: DocumentCategory): Promise<Document[]> {
    return this.db.document.findMany({
      where: { familyId, ...(includeDeleted ? {} : active), ...(documentType ? { documentType } : {}) },
      orderBy: { uploadedAt: 'desc' },
    });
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

  destroy(id: string): Promise<Document> {
    return this.db.document.delete({ where: { id } });
  }
}

export const documentRepository = new DocumentRepository(prisma);
