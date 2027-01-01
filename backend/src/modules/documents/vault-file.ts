import path from 'node:path';
import { AppError } from '../../utils/app-error.js';

export const MAX_VAULT_FILE_BYTES = 15 * 1024 * 1024;

const ALLOWED_EXTENSIONS = new Set([
  'pdf',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'heic',
  'txt',
  'doc',
  'docx',
  'xls',
  'xlsx',
]);

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/heic',
  'text/plain',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export function sanitizeFileName(name: string): string {
  const base = path.basename(name).replace(/[^A-Za-z0-9._-]/g, '_');
  return base && base !== '.' && base !== '..' ? base.slice(0, 180) : 'upload';
}

export function assertAllowedVaultFile(fileName: string, mimeType: string | undefined, size?: number): void {
  const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
  const mime = (mimeType ?? '').split(';')[0]?.trim().toLowerCase() ?? '';
  const extensionAllowed = ALLOWED_EXTENSIONS.has(extension);
  const mimeAllowed = mime === '' || mime === 'application/octet-stream' || ALLOWED_MIME_TYPES.has(mime);
  if (!extensionAllowed || !mimeAllowed) {
    throw new AppError(400, 'Bad Request', 'Choose a PDF, image, text, or Office document');
  }
  if (typeof size === 'number' && size > MAX_VAULT_FILE_BYTES) {
    throw new AppError(400, 'Bad Request', 'File must be 15 MB or smaller');
  }
}
