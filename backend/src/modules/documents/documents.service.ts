import { access, mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Document, DocumentCategory } from '@prisma/client';
import { dateOnly, iso, parseDate } from '../../utils/http.js';
import { AppError } from '../../utils/app-error.js';
import { assetRepository } from '../assets/assets.repository.js';
import { familyRepository } from '../families/index.js';
import { recordActivity } from '../notifications/activity.js';
import type { VaultScope } from '../families/family.service.js';
import { canCreateOwnDocument, canDeleteDocument, canEditDocument, canManageDocumentAccess, canViewDocument, sharesWithHousehold, storedVisibility, visibilityFromShareFlag, writableVisibility } from '../vault/permissions.js';
import type { RecordVisibility } from '@prisma/client';
import { notificationRepository } from '../notifications/notifications.repository.js';
import type { MemberRepository } from '../family-members/member.repository.js';
import type { FamilyService } from '../families/family.service.js';
import type { DocumentCreate, DocumentResponse, DocumentUpdate } from './documents.types.js';
import type { DocumentRepository } from './documents.repository.js';
import { documentUploadRelativePath, resolveInsideUploadRoot, trustedDocumentFilePath, trustedDocumentRelativePath, writableCreateStorageUrl } from './trusted-storage.js';
import { objectStore, storageProvider } from './object-storage.js';
import { assertAllowedVaultFile, sanitizeFileName } from './vault-file.js';

const PENDING_STORAGE = 'pending';

export class DocumentService {
  constructor(
    private readonly documents: DocumentRepository,
    private readonly families: FamilyService,
    private readonly members: MemberRepository,
  ) {}

  async list(familyId: string, actorId: string, includeDeleted: boolean, documentType?: DocumentCategory): Promise<DocumentResponse[]> {
    await familyRepository.restoreOriginRecords(actorId, familyId);
    const scope = await this.scope(familyId, actorId);
    const [documents, assets, ownedIds] = await Promise.all([
      this.documents.list(familyId, includeDeleted, documentType),
      assetRepository.list(familyId, { includeDeleted }),
      familyRepository.ownedRecordIds(actorId, familyId, 'documents', includeDeleted),
    ]);
    const extra = (await this.documents.findByIds(ownedIds, includeDeleted)).filter((document) => !documentType || document.documentType === documentType);
    const merged = [...new Map([...documents, ...extra].map((document) => [document.id, document])).values()];
    const parents = new Map(assets.map((asset) => [asset.id, asset]));
    const visible = merged.filter((document) => canReadDocument(scope, actorId, document, document.assetId ? parents.get(document.assetId) ?? null : null));
    return this.present(visible);
  }

  async create(familyId: string, actorId: string, input: DocumentCreate): Promise<DocumentResponse> {
    const scope = await this.scope(familyId, actorId);
    this.assertCanWriteRecords(scope);
    if (!canCreateOwnDocument(true)) {
      throw new AppError(403, 'Forbidden', 'Join the household before adding a record');
    }
    await this.assertAsset(familyId, input.assetId);
    const parent = input.assetId ? await assetRepository.findInFamily(familyId, input.assetId) : null;
    if (parent && !canEditDocument(recordAccess(scope, actorId, parent, scope.assetShares, scope.legacyAssetIds, scope.assetEditors))) {
      throw new AppError(403, 'Forbidden', 'You can update records you created or that were shared with you');
    }
    const ownerMemberId = input.ownerMemberId ?? (parent ? null : [...scope.memberIds][0] ?? null);
    this.assertOwnRecord(scope, actorId, ownerMemberId);
    await this.assertOwner(familyId, ownerMemberId);
    const createdByUserId = parent?.createdByUserId ?? actorId;
    const visibility = writableVisibility(parent ? parent.visibility : visibilityFromShareFlag(input.isSharedWithFamily, input.visibility));
    const created = await this.documents.create({
      familyId,
      assetId: input.assetId ?? null,
      ownerMemberId,
      createdByUserId,
      uploadedById: actorId,
      documentType: input.documentType ?? null,
      fileName: input.fileName.trim(),
      originalFileName: (input.originalFileName ?? input.fileName).trim(),
      storageUrl: writableCreateStorageUrl(input.storageUrl),
      mimeType: input.mimeType ?? null,
      fileSizeBytes: input.fileSizeBytes ?? null,
      expiryDate: parseDate(input.expiryDate),
      isSharedWithFamily: sharesWithHousehold(visibility),
      visibility,
      isDeleted: false,
    });
    await familyRepository.stampOrigin('documents', created.id);
    if (visibility === 'SHARED') await this.applyShares(familyId, created.id, input.sharedWithUserIds ?? [], input.sharedEditorIds);
    await notifyDocumentAdded(familyId, actorId, created.fileName, created.id, Boolean(created.isSharedWithFamily));
    const [presented] = await this.present([created]);
    return presented;
  }

  async get(familyId: string, documentId: string, actorId: string): Promise<DocumentResponse> {
    const scope = await this.scope(familyId, actorId);
    const document = await this.requireDocument(familyId, documentId, actorId);
    await this.assertReadable(scope, actorId, document);
    const [presented] = await this.present([document]);
    return presented;
  }

  async upload(
    familyId: string,
    documentId: string,
    actorId: string,
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number },
  ): Promise<DocumentResponse> {
    const scope = await this.scope(familyId, actorId);
    this.assertCanWriteRecords(scope);
    const current = await this.requireDocument(familyId, documentId, actorId);
    if (!canReadDocument(scope, actorId, current, await this.parentOf(current))) {
      throw new AppError(404, 'Not Found', 'Document not found');
    }
    if (!canMaintainDocument(scope, actorId, current) && !(await this.canAttachFile(scope, actorId, current))) {
      throw new AppError(403, 'Forbidden', 'You can update records you created or that you can edit');
    }
    const safeName = sanitizeFileName(file.originalname || current.fileName);
    assertAllowedVaultFile(safeName, file.mimetype, file.size);
    const relative = documentUploadRelativePath(current.familyId, current.id, safeName);
    const storageUrl = await storeUploadedFile(relative, file.buffer, file.mimetype || 'application/octet-stream');
    try {
      const uploaded = await this.documents.update(current.id, {
        storageUrl,
        originalFileName: safeName,
        mimeType: file.mimetype || null,
        fileSizeBytes: BigInt(file.size),
        uploadedAt: new Date(),
      });
      await removeStoredFile(current, storageUrl);
      await this.syncAssetFile(current.assetId);
      const [presented] = await this.present([uploaded]);
      return presented;
    } catch (error) {
      await removeStoredUrl(storageUrl, current);
      throw error;
    }
  }

  async download(familyId: string, documentId: string, actorId: string): Promise<DocumentDownload> {
    const scope = await this.scope(familyId, actorId);
    const document = await this.requireDocument(familyId, documentId, actorId);
    await this.assertReadable(scope, actorId, document);
    if (/^https?:\/\//i.test(document.storageUrl)) {
      if (process.env.NODE_ENV === 'production') {
        throw new AppError(404, 'Not Found', 'Document file has not been uploaded');
      }
      return { kind: 'redirect', url: document.storageUrl };
    }
    if (document.storageUrl.startsWith('object:')) {
      const key = trustedDocumentRelativePath(document);
      if (!key || !(await objectStore().exists(key))) {
        throw new AppError(404, 'Not Found', 'Document file has not been uploaded');
      }
      return {
        kind: 'bytes',
        bytes: await objectStore().get(key),
        fileName: document.originalFileName || document.fileName,
        mimeType: document.mimeType || 'application/octet-stream',
      };
    }
    const filePath = trustedDocumentFilePath(document);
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
    const scope = await this.scope(familyId, actorId);
    const document = await this.requireDocument(familyId, documentId, actorId);
    await this.assertReadable(scope, actorId, document);
    if (!/^https?:\/\//i.test(document.storageUrl)) {
      throw new AppError(404, 'Not Found', 'Document content is not available at a URL');
    }
    return document.storageUrl;
  }

  async update(familyId: string, documentId: string, actorId: string, input: DocumentUpdate): Promise<DocumentResponse> {
    const scope = await this.scope(familyId, actorId);
    this.assertCanWriteRecords(scope);
    const current = await this.requireDocument(familyId, documentId, actorId);
    await this.assertCanEdit(scope, actorId, current);
    const nextVisibility = input.visibility !== undefined || input.isSharedWithFamily !== undefined
      ? writableVisibility(visibilityFromShareFlag(input.isSharedWithFamily, input.visibility))
      : undefined;
    const sharingChanged = nextVisibility !== undefined && nextVisibility !== current.visibility;
    const sharesChanged = input.sharedWithUserIds !== undefined || input.sharedEditorIds !== undefined;
    const ownerChanged = input.ownerMemberId !== undefined && input.ownerMemberId !== current.ownerMemberId;
    if (sharingChanged || sharesChanged || ownerChanged || input.lastReviewedAt !== undefined) this.assertCanManageAccess(actorId, current);
    if (nextVisibility === 'SHARED' && (input.sharedWithUserIds?.length ?? 0) === 0 && !sharesChanged) {
      throw new AppError(400, 'Bad Request', 'Choose who can see this document');
    }
    if (sharingChanged && current.assetId && nextVisibility) {
      await assetRepository.update(current.assetId, {
        familyAccessible: sharesWithHousehold(nextVisibility),
        visibility: nextVisibility,
        lastReviewedAt: new Date(),
        updatedAt: new Date(),
      });
      await this.documents.shareForAsset(current.assetId, nextVisibility);
    }
    if (input.lastReviewedAt && current.assetId) {
      await assetRepository.update(current.assetId, {
        lastReviewedAt: new Date(input.lastReviewedAt),
        updatedAt: new Date(),
      });
    }
    if (input.ownerMemberId !== undefined) await this.assertOwner(familyId, input.ownerMemberId);
    const updated = await this.documents.update(current.id, {
      fileName: input.fileName?.trim(),
      ownerMemberId: input.ownerMemberId,
      documentType: input.documentType,
      expiryDate: input.expiryDate === undefined ? undefined : parseDate(input.expiryDate),
      ...(nextVisibility ? { visibility: nextVisibility, isSharedWithFamily: sharesWithHousehold(nextVisibility) } : {}),
      lastReviewedAt: sharingChanged ? new Date() : input.lastReviewedAt === undefined ? undefined : input.lastReviewedAt ? new Date(input.lastReviewedAt) : null,
    });
    if (nextVisibility && nextVisibility !== 'SHARED') await this.documents.replaceShares(updated.id, []);
    if (nextVisibility === 'SHARED' || (current.visibility === 'SHARED' && sharesChanged && !sharingChanged)) {
      await this.applyShares(familyId, updated.id, input.sharedWithUserIds ?? [], input.sharedEditorIds);
    }
    if (sharingChanged) {
      await notifyShareChange(familyId, actorId, updated.fileName, updated.id, updated.visibility, current.visibility, input.sharedWithUserIds ?? []);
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
    const [presented] = await this.present([updated]);
    return presented;
  }

  async remove(familyId: string, documentId: string, actorId: string): Promise<void> {
    const scope = await this.scope(familyId, actorId);
    this.assertCanWriteRecords(scope);
    const document = await this.requireDocument(familyId, documentId, actorId);
    await this.assertReadable(scope, actorId, document);
    this.assertCanDelete(actorId, document);
    await this.documents.update(document.id, { isDeleted: true, archivedAt: new Date() });
    await this.syncAssetFile(document.assetId);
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
    const scope = await this.scope(familyId, actorId);
    this.assertCanWriteRecords(scope);
    const document = await this.documents.findAny(familyId, documentId) ?? await this.documents.findOwned(documentId, actorId);
    if (!document?.isDeleted) throw new AppError(404, 'Not Found', 'Archived document not found');
    this.assertCanDelete(actorId, document);
    if (document.assetId) {
      const asset = await assetRepository.findAny(familyId, document.assetId) ?? await assetRepository.findOwned(document.assetId, actorId);
      if (asset?.isDeleted) throw new AppError(400, 'Bad Request', 'Restore the record this document belongs to');
    }
    const restoredRow = await this.documents.update(document.id, { isDeleted: false, archivedAt: null });
    const [restored] = await this.present([restoredRow]);
    await this.syncAssetFile(document.assetId);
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
    const scope = await this.scope(familyId, actorId);
    this.assertCanWriteRecords(scope);
    const document = await this.documents.findAny(familyId, documentId) ?? await this.documents.findOwned(documentId, actorId);
    if (!document) throw new AppError(404, 'Not Found', 'Document not found');
    if (!document.isDeleted) throw new AppError(400, 'Bad Request', 'Archive the document before deleting it');
    this.assertCanDelete(actorId, document);
    await removeStoredUrl(document.storageUrl, document);
    try {
      await this.documents.destroy(document.id);
    } catch {
      throw new AppError(400, 'Bad Request', 'This document could not be deleted');
    }
    await this.syncAssetFile(document.assetId);
  }

  private async requireDocument(familyId: string, documentId: string, actorId: string): Promise<Document> {
    const document = await this.documents.findInFamily(familyId, documentId) ?? await this.ownedElsewhere(actorId, documentId);
    if (!document) throw new AppError(404, 'Not Found', 'Document not found');
    return document;
  }

  private async ownedElsewhere(actorId: string, documentId: string): Promise<Document | null> {
    const document = await this.documents.findActive(documentId);
    if (!document || document.createdByUserId !== actorId) return null;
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

  private async syncAssetFile(assetId: string | null): Promise<void> {
    if (!assetId) return;
    const rows = await this.documents.listByAsset(assetId);
    const available = rows.some((row) => row.isDeleted !== true && hasStoredFile(row.storageUrl));
    await assetRepository.update(assetId, { documentAvailable: available });
  }

  private async scope(familyId: string, actorId: string): Promise<VaultScope> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    return this.families.vaultScope(familyId, actorId, membership);
  }

  private async present(documents: Document[]): Promise<DocumentResponse[]> {
    const ids = [...new Set(documents.map((document) => document.createdByUserId).filter((id): id is string => Boolean(id)))];
    const [names, shares] = await Promise.all([
      this.documents.creatorNames(ids),
      this.documents.sharesFor(documents.map((document) => document.id)),
    ]);
    const nameById = new Map(names.map((user) => [user.id, user.fullName]));
    return documents.map((document) => toDocument(
      document,
      document.createdByUserId ? nameById.get(document.createdByUserId) ?? null : null,
      shares.filter((share) => share.documentId === document.id).map((share) => ({ userId: share.sharedWithUserId, canEdit: share.canEdit })),
    ));
  }

  private async applyShares(familyId: string, documentId: string, userIds: string[], editorIds: string[] | undefined): Promise<void> {
    const members = await familyRepository.listMemberships(familyId);
    const allowed = new Set(members.map((member) => member.userId));
    const unique = [...new Set(userIds)];
    if (unique.length === 0) throw new AppError(400, 'Bad Request', 'Choose who can see this document');
    if (unique.some((userId) => !allowed.has(userId))) throw new AppError(400, 'Bad Request', 'Share only with people in this household');
    const editors = new Set(editorIds ?? unique);
    await this.documents.replaceShares(documentId, unique.map((userId) => ({ userId, canEdit: editors.has(userId) })));
  }

  private async parentOf(document: Document) {
    if (!document.assetId) return null;
    return assetRepository.findInFamily(document.familyId, document.assetId);
  }

  private async canAttachFile(scope: VaultScope, actorId: string, document: Document): Promise<boolean> {
    if (!document.assetId) return false;
    const asset = await assetRepository.findInFamily(document.familyId, document.assetId);
    return Boolean(asset && canEditDocument(recordAccess(scope, actorId, asset, scope.assetShares, scope.legacyAssetIds, scope.assetEditors)));
  }

  private async assertCanEdit(scope: VaultScope, actorId: string, document: Document): Promise<void> {
    await this.assertReadable(scope, actorId, document);
    if (canMaintainDocument(scope, actorId, document)) return;
    throw new AppError(403, 'Forbidden', 'You can update records you created or that you can edit');
  }

  private assertCanManageAccess(actorId: string, document: Pick<Document, 'createdByUserId' | 'uploadedById'>): void {
    if (canManageDocumentAccess(actorId, creatorId(document))) return;
    throw new AppError(403, 'Forbidden', 'Only the person who created this record can change who can see it');
  }

  private assertCanDelete(actorId: string, document: Pick<Document, 'createdByUserId' | 'uploadedById'>): void {
    if (canDeleteDocument(actorId, creatorId(document))) return;
    throw new AppError(403, 'Forbidden', 'Only the person who created this record can delete it');
  }

  private assertCanWriteRecords(scope: VaultScope): void {
    if (scope.canWriteRecords) return;
    throw new AppError(403, 'Forbidden', 'Viewers can read household records and cannot change them');
  }

  private async assertReadable(scope: VaultScope, actorId: string, document: Document): Promise<void> {
    const parent = document.assetId ? await assetRepository.findInFamily(document.familyId, document.assetId) : null;
    if (!canReadDocument(scope, actorId, document, parent)) {
      throw new AppError(404, 'Not Found', 'Document not found');
    }
  }

  private assertOwnRecord(scope: VaultScope, _actorId: string, ownerMemberId: string | null | undefined): void {
    if (scope.canManageVault || !ownerMemberId || scope.memberIds.has(ownerMemberId)) return;
    throw new AppError(403, 'Forbidden', 'You can only create documents you own');
  }

}

export type DocumentDownload =
  | { kind: 'redirect'; url: string }
  | { kind: 'file'; path: string; fileName: string; mimeType: string }
  | { kind: 'bytes'; bytes: Buffer; fileName: string; mimeType: string };

export const pendingStorageUrl = PENDING_STORAGE;

function creatorId(document: { createdByUserId?: string | null; uploadedById: string | null }): string | null {
  return document.createdByUserId ?? document.uploadedById;
}

function canMaintainDocument(scope: VaultScope, actorId: string, document: Pick<Document, 'id' | 'createdByUserId' | 'uploadedById' | 'visibility'>): boolean {
  return canEditDocument(recordAccess(scope, actorId, { ...document, createdByUserId: creatorId(document) }, scope.documentShares, scope.legacyDocumentIds, scope.documentEditors));
}

function canReadAsset(scope: VaultScope, actorId: string, asset: { id: string; createdByUserId: string | null; visibility: RecordVisibility }): boolean {
  return canViewDocument(recordAccess(scope, actorId, { ...asset, visibility: storedVisibility(asset.visibility) }, scope.assetShares, scope.legacyAssetIds));
}

function recordAccess(
  scope: VaultScope,
  actorId: string,
  record: { id: string; createdByUserId: string | null; visibility: RecordVisibility },
  shares: Set<string>,
  grants: Set<string> = scope.legacyDocumentIds,
  editors: Set<string> = new Set(),
) {
  return {
    actorId,
    createdByUserId: record.createdByUserId,
    visibility: storedVisibility(record.visibility),
    sharedWithActor: shares.has(record.id),
    sharedEditor: editors.has(record.id),
    householdEditor: scope.canManageVault && scope.canWriteRecords,
    legacyReleased: scope.legacyReleased,
    actorIsExecutor: scope.actorIsExecutor,
    legacyGrant: grants.has(record.id),
  };
}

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

async function notifyShareChange(
  familyId: string,
  actorId: string,
  fileName: string,
  documentId: string,
  visibility: RecordVisibility,
  previous: RecordVisibility,
  recipients: string[],
): Promise<void> {
  const memberships = await familyRepository.listMemberships(familyId);
  const household = visibility === 'HOUSEHOLD' || previous === 'HOUSEHOLD';
  const shared = visibility === 'HOUSEHOLD' || visibility === 'SHARED';
  const audience = household ? memberships : memberships.filter((member) => member.userId === actorId || recipients.includes(member.userId));
  const notice = { relatedEntityType: 'DOCUMENT', relatedEntityId: documentId };
  await notificationRepository.create({
    familyId,
    userId: actorId,
    notificationType: 'DOCUMENT',
    title: shared ? 'Document shared' : 'Document unshared',
    message: shared ? `${fileName} is now shared.` : `${fileName} is private again.`,
    ...notice,
  });
  for (const membership of audience) {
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

function hasStoredFile(storageUrl: string | null | undefined): boolean {
  const value = storageUrl ?? '';
  return value.startsWith('local:') || value.startsWith('object:') || /^https?:\/\//i.test(value);
}

function canReadDocument(
  scope: VaultScope,
  actorId: string,
  document: Document,
  parent: { id: string; createdByUserId: string | null; visibility: RecordVisibility } | null,
): boolean {
  if (parent && canReadAsset(scope, actorId, parent)) return true;
  return canViewDocument({
    actorId,
    createdByUserId: creatorId(document),
    visibility: storedVisibility(document.visibility),
    sharedWithActor: scope.documentShares.has(document.id),
    legacyReleased: scope.legacyReleased,
    actorIsExecutor: scope.actorIsExecutor,
    legacyGrant: parent ? false : scope.legacyDocumentIds.has(document.id),
  });
}

async function fileExists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function storeUploadedFile(relative: string, bytes: Buffer, contentType: string): Promise<string> {
  if (storageProvider() === 's3') {
    await objectStore().put(relative, bytes, contentType);
    return `object:${relative}`;
  }
  const destination = resolveInsideUploadRoot(relative);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, bytes);
  return `local:${relative}`;
}

async function removeStoredFile(document: Document, nextStorageUrl: string): Promise<void> {
  if (document.storageUrl === nextStorageUrl) return;
  await removeStoredUrl(document.storageUrl, document);
}

export async function removeStoredUrl(storageUrl: string, document: { id: string; familyId: string; originFamilyId?: string | null }): Promise<void> {
  const ref = { ...document, storageUrl };
  if (storageUrl.startsWith('object:')) {
    const key = trustedDocumentRelativePath(ref);
    if (key) await objectStore().delete(key).catch(() => undefined);
    return;
  }
  const previous = trustedDocumentFilePath(ref);
  if (previous) await unlink(previous).catch(() => undefined);
}

function toDocument(document: Document, createdByName: string | null = null, sharedWith: { userId: string; canEdit: boolean }[] = []): DocumentResponse {
  return {
    id: document.id,
    familyId: document.familyId,
    assetId: document.assetId,
    ownerMemberId: document.ownerMemberId,
    createdByUserId: document.createdByUserId,
    createdByName,
    uploadedById: document.uploadedById,
    documentType: document.documentType,
    fileName: document.fileName,
    originalFileName: document.originalFileName,
    storageUrl: document.storageUrl,
    mimeType: document.mimeType,
    fileSizeBytes: document.fileSizeBytes === null ? null : Number(document.fileSizeBytes),
    expiryDate: dateOnly(document.expiryDate),
    isSharedWithFamily: document.visibility === 'HOUSEHOLD',
    visibility: document.visibility,
    sharedWith,
    isDeleted: document.isDeleted ?? false,
    lastReviewedAt: iso(document.lastReviewedAt),
    createdAt: iso(document.createdAt),
    uploadedAt: iso(document.uploadedAt),
  };
}
