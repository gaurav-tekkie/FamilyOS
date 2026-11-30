import type { Document, DocumentCategory } from '@prisma/client';
import { dateOnly, iso, parseDate } from '../controller/request.js';
import type { DocumentCreate, DocumentResponse, DocumentUpdate } from '../dto/documents.dto.js';
import { AppError } from '../exception/app-error.js';
import { DocumentRepository } from '../repository/documents.repository.js';
import { MemberRepository } from '../repository/members.repository.js';
import { FamilyService } from './families.service.js';

export class DocumentService {
  constructor(
    private readonly documents: DocumentRepository,
    private readonly families: FamilyService,
    private readonly members: MemberRepository,
  ) {}

  async list(familyId: string, actorId: string, includeDeleted: boolean, documentType?: DocumentCategory): Promise<DocumentResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    return (await this.documents.list(familyId, includeDeleted, documentType)).map(toDocument);
  }

  async create(familyId: string, actorId: string, input: DocumentCreate): Promise<DocumentResponse> {
    await this.families.authorizeManager(familyId, actorId);
    await this.assertOwner(familyId, input.ownerMemberId);
    const document = await this.documents.create({
      familyId,
      ownerMemberId: input.ownerMemberId ?? null,
      uploadedById: actorId,
      documentType: input.documentType ?? null,
      fileName: input.fileName.trim(),
      originalFileName: (input.originalFileName ?? input.fileName).trim(),
      storageUrl: input.storageUrl.trim(),
      mimeType: input.mimeType ?? null,
      fileSizeBytes: input.fileSizeBytes ?? null,
      expiryDate: parseDate(input.expiryDate),
      isSharedWithFamily: input.isSharedWithFamily ?? false,
      isDeleted: false,
    });
    return toDocument(document);
  }

  async get(familyId: string, documentId: string, actorId: string): Promise<DocumentResponse> {
    await this.families.authorizeMember(familyId, actorId);
    return toDocument(await this.requireDocument(familyId, documentId));
  }

  async contentUrl(familyId: string, documentId: string, actorId: string): Promise<string> {
    await this.families.authorizeMember(familyId, actorId);
    const document = await this.requireDocument(familyId, documentId);
    if (!/^https?:\/\//i.test(document.storageUrl)) {
      throw new AppError(404, 'Not Found', 'Document content is not available at a URL');
    }
    return document.storageUrl;
  }

  async update(familyId: string, documentId: string, actorId: string, input: DocumentUpdate): Promise<DocumentResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const current = await this.requireDocument(familyId, documentId);
    if (input.ownerMemberId !== undefined) {
      await this.assertOwner(familyId, input.ownerMemberId);
    }
    const document = await this.documents.update(current.id, {
      ownerMemberId: input.ownerMemberId,
      documentType: input.documentType,
      expiryDate: input.expiryDate === undefined ? undefined : parseDate(input.expiryDate),
      isSharedWithFamily: input.isSharedWithFamily,
      lastReviewedAt: input.lastReviewedAt === undefined ? undefined : input.lastReviewedAt ? new Date(input.lastReviewedAt) : null,
    });
    return toDocument(document);
  }

  async remove(familyId: string, documentId: string, actorId: string): Promise<void> {
    await this.families.authorizeManager(familyId, actorId);
    const document = await this.requireDocument(familyId, documentId);
    await this.documents.update(document.id, { isDeleted: true });
  }

  private async requireDocument(familyId: string, documentId: string): Promise<Document> {
    const document = await this.documents.findInFamily(familyId, documentId);
    if (!document) {
      throw new AppError(404, 'Not Found', 'Document not found');
    }
    return document;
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

function toDocument(document: Document): DocumentResponse {
  return {
    id: document.id,
    familyId: document.familyId,
    ownerMemberId: document.ownerMemberId,
    uploadedById: document.uploadedById,
    documentType: document.documentType,
    fileName: document.fileName,
    originalFileName: document.originalFileName,
    storageUrl: document.storageUrl,
    mimeType: document.mimeType,
    fileSizeBytes: document.fileSizeBytes === null ? null : Number(document.fileSizeBytes),
    expiryDate: dateOnly(document.expiryDate),
    isSharedWithFamily: document.isSharedWithFamily ?? false,
    isDeleted: document.isDeleted ?? false,
    lastReviewedAt: iso(document.lastReviewedAt),
    createdAt: iso(document.createdAt),
    uploadedAt: iso(document.uploadedAt),
  };
}
