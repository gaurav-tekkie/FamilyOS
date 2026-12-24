import path from 'node:path';
import { AppError } from '../../utils/app-error.js';

const uploadRoot = path.resolve(process.cwd(), 'data', 'uploads');
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const documentPath = new RegExp(`^(${uuid})\\/(${uuid})\\/([^/]+)$`, 'i');

export type StoredDocumentRef = {
  id: string;
  familyId: string;
  originFamilyId?: string | null;
  storageUrl: string;
};

export function writableCreateStorageUrl(value: string | undefined): string {
  const trimmed = (value ?? 'pending').trim();
  if (!trimmed || trimmed === 'pending') return 'pending';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  throw new AppError(400, 'Bad Request', 'Upload the file instead of supplying a storage path');
}

export function trustedDocumentRelativePath(document: StoredDocumentRef): string | null {
  if (!document.storageUrl.startsWith('local:')) return null;
  const relative = document.storageUrl.slice('local:'.length).replace(/\\/g, '/');
  const match = documentPath.exec(relative);
  if (!match) return null;
  const folderFamilyId = match[1];
  const documentId = match[2];
  const fileName = match[3];
  if (!folderFamilyId || !documentId || !fileName || fileName === '.' || fileName === '..') return null;
  if (documentId.toLowerCase() !== document.id.toLowerCase()) return null;
  const allowedFamily = folderFamilyId.toLowerCase() === document.familyId.toLowerCase()
    || (document.originFamilyId != null && folderFamilyId.toLowerCase() === document.originFamilyId.toLowerCase());
  if (!allowedFamily) return null;
  return `${folderFamilyId}/${documentId}/${fileName}`;
}

export function trustedDocumentFilePath(document: StoredDocumentRef): string | null {
  const relative = trustedDocumentRelativePath(document);
  if (!relative) return null;
  return resolveInsideUploadRoot(relative);
}

export function resolveInsideUploadRoot(relative: string): string {
  const full = path.resolve(uploadRoot, relative);
  const fromRoot = path.relative(uploadRoot, full);
  if (fromRoot.startsWith('..') || path.isAbsolute(fromRoot)) {
    throw new AppError(400, 'Bad Request', 'Invalid upload path');
  }
  return full;
}

export function documentUploadRelativePath(familyId: string, documentId: string, fileName: string): string {
  return path.posix.join(familyId, documentId, fileName);
}
