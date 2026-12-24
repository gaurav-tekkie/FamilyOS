import { access, mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../../utils/app-error.js';

const root = path.resolve(process.cwd(), 'data', 'uploads');
const extensions: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};
const mimeByExtension: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export type StoredPhoto = {
  path: string;
  mimeType: string;
};

export function photoMimeType(file: { mimetype: string; buffer?: Buffer }): string | null {
  if (extensions[file.mimetype]) return file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype;
  return sniffPhoto(file.buffer);
}

export function assertPhoto(file: { mimetype: string; size: number; buffer?: Buffer }): void {
  if (!photoMimeType(file)) {
    throw new AppError(400, 'Bad Request', 'Choose a PNG, JPG, or WEBP photo');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new AppError(400, 'Bad Request', 'Photo must be 5 MB or smaller');
  }
}

function sniffPhoto(bytes: Buffer | undefined): string | null {
  if (!bytes || bytes.length < 12) return null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

export async function writePhoto(folder: string, mimeType: string, bytes: Buffer): Promise<string> {
  const resolved = photoMimeType({ mimetype: mimeType, buffer: bytes });
  const extension = resolved ? extensions[resolved] : undefined;
  if (!extension) throw new AppError(400, 'Bad Request', 'Choose a PNG, JPG, or WEBP photo');
  const relativeFolder = folder.split(path.sep).join('/');
  const destinationFolder = resolveInside(relativeFolder);
  await mkdir(destinationFolder, { recursive: true });
  const existing = await readdir(destinationFolder).catch(() => []);
  await Promise.all(existing.filter((name) => name.startsWith('photo.')).map((name) => unlink(path.join(destinationFolder, name)).catch(() => undefined)));
  const relative = `${relativeFolder}/photo.${extension}`;
  await writeFile(resolveInside(relative), bytes);
  return `local:${relative}`;
}

export async function readPhoto(storageUrl: string): Promise<StoredPhoto | null> {
  if (!storageUrl.startsWith('local:')) return null;
  const filePath = resolveInside(storageUrl.slice('local:'.length));
  if (!(await exists(filePath))) return null;
  const extension = path.extname(filePath).slice(1).toLowerCase();
  return { path: filePath, mimeType: mimeByExtension[extension] ?? 'application/octet-stream' };
}

export async function readMemberPhoto(memberId: string, storageUrl: string | null | undefined): Promise<StoredPhoto | null> {
  if (!storageUrl || !isTrustedMemberPhoto(memberId, storageUrl)) return null;
  return readPhoto(storageUrl);
}

export async function readUserPhoto(userId: string, storageUrl: string | null | undefined): Promise<StoredPhoto | null> {
  if (!storageUrl || !isTrustedUserPhoto(userId, storageUrl)) return null;
  return readPhoto(storageUrl);
}

export function isTrustedMemberPhoto(memberId: string, storageUrl: string): boolean {
  const relative = localRelative(storageUrl);
  if (!relative) return false;
  const match = /^members\/[0-9a-f-]{36}\/([0-9a-f-]{36})\/photo\.(jpg|jpeg|png|webp)$/i.exec(relative);
  return Boolean(match && match[1]?.toLowerCase() === memberId.toLowerCase());
}

export function isTrustedUserPhoto(userId: string, storageUrl: string): boolean {
  const relative = localRelative(storageUrl);
  if (!relative) return false;
  const match = /^users\/([0-9a-f-]{36})\/photo\.(jpg|jpeg|png|webp)$/i.exec(relative);
  return Boolean(match && match[1]?.toLowerCase() === userId.toLowerCase());
}

export function assertClientPhotoUrl(photoUrl: string | null | undefined): void {
  if (photoUrl === undefined || photoUrl === null || photoUrl.trim() === '') return;
  throw new AppError(400, 'Bad Request', 'Upload a photo instead of supplying a storage path');
}

function localRelative(storageUrl: string): string | null {
  if (!storageUrl.startsWith('local:')) return null;
  return storageUrl.slice('local:'.length).replace(/\\/g, '/');
}

export async function readFolderPhoto(folder: string): Promise<StoredPhoto | null> {
  const destinationFolder = resolveInside(folder);
  const names = await readdir(destinationFolder).catch(() => []);
  const photo = names.find((name) => name.startsWith('photo.'));
  if (!photo) return null;
  return readPhoto(`local:${folder}/${photo}`);
}

function resolveInside(relative: string): string {
  const destination = path.resolve(root, relative);
  const rootWithSep = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  if (destination !== root && !destination.startsWith(rootWithSep)) {
    throw new AppError(400, 'Bad Request', 'Invalid photo path');
  }
  return destination;
}

async function exists(filePath: string): Promise<boolean> {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}
