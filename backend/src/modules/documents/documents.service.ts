import { access, mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Document, DocumentCategory, FamilyRole } from '@prisma/client';
import { dateOnly, iso, parseDate } from '../../utils/http.js';
import { AppError } from '../../utils/app-error.js';
import { assetRepository } from '../assets/assets.repository.js';
import { familyRepository } from '../families/index.js';
import { recordActivity } from '../notifications/activity.js';
import { notificationRepository } from '../notifications/notifications.repository.js';
import type { MemberRepository } from '../family-members/member.repository.js';
import type { FamilyService } from '../families/family.service.js';
import type { DocumentCreate, DocumentResponse, DocumentUpdate } from './documents.types.js';
import type { DocumentRepository } from './documents.repository.js';

const uploadRoot = path.resolve(process.cwd(), 'data', 'uploads');
const PENDING_STORAGE = 'pending';

export class DocumentService {
  constructor(
    private readonly documents: DocumentRepository,
    private readonly families: FamilyService,
    private readonly members: MemberRepository,
  ) {}

  async list(familyId: string, actorId: string, includeDeleted: boolean, documentType?: DocumentCategory): Promise<DocumentResponse[]> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    const documents = await this.documents.list(familyId, includeDeleted, documentType);
    return documents.filter((document) => canReadDocument(membership.role, document, actorId)).map(toDocument);
  }

  async create(familyId: string, actorId: string, input: DocumentCreate): Promise<DocumentResponse> {
    await this.families.authorizeManager(familyId, actorId);
    await this.assertOwner(familyId, input.ownerMemberId);
    await this.assertAsset(familyId, input.assetId);
    const created = await this.documents.create({
      familyId,
      assetId: input.assetId ?? null,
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
    await notifyDocumentAdded(familyId, actorId, created.fileName, created.id, Boolean(created.isSharedWithFamily));
    return toDocument(created);
  }

  async get(familyId: string, documentId: string, actorId: string): Promise<DocumentResponse> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    const document = await this.requireDocument(familyId, documentId);
    assertReadable(membership.role, document, actorId);
    return toDocument(document);
  }

  async upload(
    familyId: string,
    documentId: string,
    actorId: string,
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number },
  ): Promise<DocumentResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const current = await this.requireDocument(familyId, documentId);
    const safeName = sanitizeFileName(file.originalname || current.fileName);
    const relative = path.posix.join(familyId, documentId, safeName);
    const destination = resolveInsideRoot(relative);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, file.buffer);
    await removeStoredFile(current.storageUrl, destination);
    return toDocument(await this.documents.update(current.id, {
      storageUrl: `local:${relative}`,
      originalFileName: safeName,
      mimeType: file.mimetype || null,
      fileSizeBytes: BigInt(file.size),
      uploadedAt: new Date(),
    }));
  }

  async download(familyId: string, documentId: string, actorId: string): Promise<DocumentDownload> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    const document = await this.requireDocument(familyId, documentId);
    assertReadable(membership.role, document, actorId);
    if (/^https?:\/\//i.test(document.storageUrl)) {
      return { kind: 'redirect', url: document.storageUrl };
    }
    const filePath = storedFilePath(document.storageUrl);
    if (!filePath || !(await fileExists(filePath))) {
      throw new AppError(404, 'Not Found', 'Document file has not been uploaded');
    }
    return {
      kind: 'file',
      path: filePath,
      fileName: document.originalFileName || document.fileName,
      mimeType: document.mimeType || 'application/octet-stream',
    };
  }

  async contentUrl(familyId: string, documentId: string, actorId: string): Promise<string> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    const document = await this.requireDocument(familyId, documentId);
    assertReadable(membership.role, document, actorId);
    if (!/^https?:\/\//i.test(document.storageUrl)) {
      throw new AppError(404, 'Not Found', 'Document content is not available at a URL');
    }
    return document.storageUrl;
  }

  async update(familyId: string, documentId: string, actorId: string, input: DocumentUpdate): Promise<DocumentResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const current = await this.requireDocument(familyId, documentId);
    if (input.ownerMemberId !== undefined) await this.assertOwner(familyId, input.ownerMemberId);
    const updated = await this.documents.update(current.id, {
      fileName: input.fileName?.trim(),
      ownerMemberId: input.ownerMemberId,
      documentType: input.documentType,
      expiryDate: input.expiryDate === undefined ? undefined : parseDate(input.expiryDate),
      isSharedWithFamily: input.isSharedWithFamily,
      lastReviewedAt: input.lastReviewedAt === undefined ? undefined : input.lastReviewedAt ? new Date(input.lastReviewedAt) : null,
    });
    if (input.isSharedWithFamily !== undefined && Boolean(input.isSharedWithFamily) !== Boolean(current.isSharedWithFamily)) {
      await notifyShareChange(familyId, actorId, updated.fileName, updated.id, Boolean(input.isSharedWithFamily));
    } else {
      await recordActivity({
        familyId,
        actorId,
        title: 'Document updated',
        message: `${updated.fileName} was updated.`,
        notificationType: 'DOCUMENT',
        relatedEntityType: 'DOCUMENT',
        relatedEntityId: updated.id,
        audience: updated.isSharedWithFamily ? 'family' : 'actor',
      });
    }
    return toDocument(updated);
  }

  async remove(familyId: string, documentId: string, actorId: string): Promise<void> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    const document = await this.requireDocument(familyId, documentId);
    await this.assertCanChangeDocument(membership.role, familyId, actorId, document, 'archive');
    await this.documents.update(document.id, { isDeleted: true });
    await recordActivity({
      familyId,
      actorId,
      title: 'Document archived',
      message: `${document.fileName} was archived.`,
      notificationType: 'DOCUMENT',
      relatedEntityType: 'DOCUMENT',
      relatedEntityId: document.id,
      audience: document.isSharedWithFamily ? 'family' : 'actor',
    });
  }

  async restore(familyId: string, documentId: string, actorId: string): Promise<DocumentResponse> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    const document = await this.documents.findAny(familyId, documentId);
    if (!document?.isDeleted) throw new AppError(404, 'Not Found', 'Archived document not found');
    await this.assertCanChangeDocument(membership.role, familyId, actorId, document, 'restore');
    if (document.assetId) {
      const asset = await assetRepository.findAny(familyId, document.assetId);
      if (asset?.isDeleted) throw new AppError(400, 'Bad Request', 'Restore the record this document belongs to');
    }
    const restored = toDocument(await this.documents.update(document.id, { isDeleted: false }));
    await recordActivity({
      familyId,
      actorId,
      title: 'Document restored',
      message: `${restored.fileName} was restored.`,
      notificationType: 'DOCUMENT',
      relatedEntityType: 'DOCUMENT',
      relatedEntityId: restored.id,
      audience: restored.isSharedWithFamily ? 'family' : 'actor',
    });
    return restored;
  }

  async purge(familyId: string, documentId: string, actorId: string): Promise<void> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    const document = await this.documents.findAny(familyId, documentId);
    if (!document) throw new AppError(404, 'Not Found', 'Document not found');
    if (!document.isDeleted) throw new AppError(400, 'Bad Request', 'Archive the document before deleting it');
    await this.assertCanChangeDocument(membership.role, familyId, actorId, document, 'delete');
    const stored = storedFilePath(document.storageUrl);
    if (stored) await unlink(stored).catch(() => undefined);
    try {
      await this.documents.destroy(document.id);
    } catch {
      throw new AppError(400, 'Bad Request', 'This document could not be deleted');
    }
  }

  private async requireDocument(familyId: string, documentId: string): Promise<Document> {
    const document = await this.documents.findInFamily(familyId, documentId);
    if (!document) throw new AppError(404, 'Not Found', 'Document not found');
    return document;
  }

  private async assertAsset(familyId: string, assetId: string | null | undefined): Promise<void> {
    if (!assetId) return;
    const asset = await assetRepository.findInFamily(familyId, assetId);
    if (!asset) throw new AppError(400, 'Bad Request', 'Document must belong to an active asset in this family');
  }

  private async assertOwner(familyId: string, memberId: string | null | undefined): Promise<void> {
    if (!memberId) return;
    const member = await this.members.findActiveById(familyId, memberId);
    if (!member) throw new AppError(400, 'Bad Request', 'Owner must be an active member of this family');
  }

  private async assertCanChangeDocument(
    role: FamilyRole,
    familyId: string,
    actorId: string,
    document: Document,
    action: 'archive' | 'restore' | 'delete',
  ): Promise<void> {
    if (managers.has(role)) return;
    const owned = await this.ownedMemberIds(familyId, actorId);
    if (document.ownerMemberId && owned.has(document.ownerMemberId)) return;
    const verb = action === 'archive' ? 'archive' : action === 'restore' ? 'restore' : 'delete';
    throw new AppError(403, 'Forbidden', `You can only ${verb} documents you own`);
  }

  private async ownedMemberIds(familyId: string, actorId: string): Promise<Set<string>> {
    const members = await this.members.listByFamily(familyId, false);
    return new Set(members.filter((member) => member.userId === actorId).map((member) => member.id));
  }
}

export type DocumentDownload =
  | { kind: 'redirect'; url: string }
  | { kind: 'file'; path: string; fileName: string; mimeType: string };

export const pendingStorageUrl = PENDING_STORAGE;

const managers = new Set<FamilyRole>(['OWNER', 'ADMIN']);

async function notifyDocumentAdded(familyId: string, actorId: string, fileName: string, documentId: string, shared: boolean): Promise<void> {
  const notice = { relatedEntityType: 'DOCUMENT', relatedEntityId: documentId };
  await notificationRepository.create({
    familyId,
    userId: actorId,
    notificationType: 'DOCUMENT',
    title: 'Document added',
    message: `${fileName} was added to the vault.`,
    ...notice,
  });
  if (!shared) return;
  const memberships = await familyRepository.listMemberships(familyId);
  for (const membership of memberships) {
    if (membership.userId === actorId) continue;
    await notificationRepository.create({
      familyId,
      userId: membership.userId,
      notificationType: 'DOCUMENT',
      title: 'A document was added',
      message: `${fileName} was added to the family vault.`,
      ...notice,
    });
  }
}

async function notifyShareChange(familyId: string, actorId: string, fileName: string, documentId: string, shared: boolean): Promise<void> {
  const memberships = await familyRepository.listMemberships(familyId);
  const notice = {
    relatedEntityType: 'DOCUMENT',
    relatedEntityId: documentId,
  };
  await notificationRepository.create({
    familyId,
    userId: actorId,
    notificationType: 'DOCUMENT',
    title: shared ? 'Document shared' : 'Document unshared',
    message: shared ? `${fileName} is now shared with your family.` : `${fileName} is private again.`,
    ...notice,
  });
  for (const membership of memberships) {
    if (membership.userId === actorId) continue;
    await notificationRepository.create({
      familyId,
      userId: membership.userId,
      notificationType: 'ACCESS',
      title: shared ? 'A document was shared with you' : 'Document access removed',
      message: shared ? `${fileName} is now visible to you.` : `You can no longer open ${fileName}.`,
      ...notice,
    });
  }
}

function canReadDocument(role: FamilyRole, document: Document, _actorId: string): boolean {
  if (managers.has(role)) return true;
  return Boolean(document.isSharedWithFamily);
}

function assertReadable(role: FamilyRole, document: Document, actorId: string): void {
  if (!canReadDocument(role, document, actorId)) {
    throw new AppError(404, 'Not Found', 'Document not found');
  }
}

function sanitizeFileName(name: string): string {
  const base = path.basename(name).replace(/[^A-Za-z0-9._-]/g, '_');
  return base && base !== '.' && base !== '..' ? base.slice(0, 180) : 'upload';
}

function resolveInsideRoot(relative: string): string {
  const full = path.resolve(uploadRoot, relative);
  const fromRoot = path.relative(uploadRoot, full);
  if (fromRoot.startsWith('..') || path.isAbsolute(fromRoot)) {
    throw new AppError(400, 'Bad Request', 'Invalid upload path');
  }
  return full;
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function storedFilePath(storageUrl: string): string | null {
  if (!storageUrl.startsWith('local:')) return null;
  return resolveInsideRoot(storageUrl.slice('local:'.length));
}

async function removeStoredFile(storageUrl: string, nextPath: string): Promise<void> {
  const previous = storedFilePath(storageUrl);
  if (!previous || previous === nextPath) return;
  await unlink(previous).catch(() => undefined);
}

function toDocument(document: Document): DocumentResponse {
  return {
    id: document.id,
    familyId: document.familyId,
    assetId: document.assetId,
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
