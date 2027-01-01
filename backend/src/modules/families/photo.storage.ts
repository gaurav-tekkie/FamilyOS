import { randomUUID } from 'node:crypto';
import { access, mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../../utils/app-error.js';
import { objectStore, storageProvider } from '../documents/object-storage.js';

function uploadRoot(): string {
  const configured = process.env.STORAGE_LOCAL_ROOT?.trim();
  return configured ? path.resolve(configured) : path.resolve(process.cwd(), 'data', 'uploads');
}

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
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

export type StoredPhoto = {
  path?: string;
  bytes?: Buffer;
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

function assertWritableStorage(): void {
  if (process.env.NODE_ENV === 'production' && storageProvider() !== 's3') {
    throw new AppError(503, 'Service Unavailable', 'Profile photo storage is not configured');
  }
}

function photoExtension(mimeType: string, bytes: Buffer): string {
  const resolved = photoMimeType({ mimetype: mimeType, buffer: bytes });
  const extension = resolved ? extensions[resolved] : undefined;
  if (!extension) throw new AppError(400, 'Bad Request', 'Choose a PNG, JPG, or WEBP photo');
  return extension;
}

async function storeBytes(relative: string, mimeType: string, bytes: Buffer): Promise<string> {
  assertWritableStorage();
  if (storageProvider() === 's3') {
    await objectStore().put(relative, bytes, mimeType);
    return `object:${relative}`;
  }
  const destination = resolveInside(relative);
  await mkdir(path.dirname(destination), { recursive: true });
  await writeFile(destination, bytes);
  return `local:${relative}`;
}

export async function writePhoto(folder: string, mimeType: string, bytes: Buffer): Promise<string> {
  const extension = photoExtension(mimeType, bytes);
  const relativeFolder = folder.split(path.sep).join('/');
  const cardMatch = new RegExp(`^cards/(${uuid})$`, 'i').exec(relativeFolder);
  if (cardMatch) {
    return storeBytes(`profile-photos/families/${cardMatch[1]}/card.${extension}`, mimeType, bytes);
  }
  const userMatch = new RegExp(`^users/(${uuid})$`, 'i').exec(relativeFolder);
  if (userMatch) {
    return storeBytes(`profile-photos/${userMatch[1]}/${randomUUID()}.${extension}`, mimeType, bytes);
  }
  const memberMatch = new RegExp(`^members/(${uuid})/(${uuid})$`, 'i').exec(relativeFolder);
  if (memberMatch) {
    return storeBytes(`profile-photos/members/${memberMatch[2]}/${randomUUID()}.${extension}`, mimeType, bytes);
  }
  throw new AppError(400, 'Bad Request', 'Invalid photo path');
}

export async function readPhoto(storageUrl: string): Promise<StoredPhoto | null> {
  const relative = storedRelative(storageUrl);
  if (!relative) return null;
  const extension = path.extname(relative).slice(1).toLowerCase();
  const mimeType = mimeByExtension[extension] ?? 'application/octet-stream';
  if (storageUrl.startsWith('object:')) {
    try {
      if (!(await objectStore().exists(relative))) return null;
      return { bytes: await objectStore().get(relative), mimeType };
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError(503, 'Service Unavailable', 'Profile photo storage is unavailable');
    }
  }
  const filePath = resolveInside(relative);
  if (!(await exists(filePath))) return null;
  return { path: filePath, mimeType };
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
  const relative = storedRelative(storageUrl);
  if (!relative) return false;
  const legacy = /^members\/[0-9a-f-]{36}\/([0-9a-f-]{36})\/photo\.(jpg|jpeg|png|webp)$/i.exec(relative);
  if (legacy) return legacy[1]?.toLowerCase() === memberId.toLowerCase();
  const next = new RegExp(`^profile-photos/members/(${uuid})/(${uuid})\\.(jpg|jpeg|png|webp)$`, 'i').exec(relative);
  return Boolean(next && next[1]?.toLowerCase() === memberId.toLowerCase());
}

export function isTrustedUserPhoto(userId: string, storageUrl: string): boolean {
  const relative = storedRelative(storageUrl);
  if (!relative) return false;
  const legacy = /^users\/([0-9a-f-]{36})\/photo\.(jpg|jpeg|png|webp)$/i.exec(relative);
  if (legacy) return legacy[1]?.toLowerCase() === userId.toLowerCase();
  const next = new RegExp(`^profile-photos/(${uuid})/(${uuid})\\.(jpg|jpeg|png|webp)$`, 'i').exec(relative);
  return Boolean(next && next[1]?.toLowerCase() === userId.toLowerCase());
}

export function assertClientPhotoUrl(photoUrl: string | null | undefined): void {
  if (photoUrl === undefined || photoUrl === null || photoUrl.trim() === '') return;
  throw new AppError(400, 'Bad Request', 'Upload a photo instead of supplying a storage path');
}

function storedRelative(storageUrl: string): string | null {
  if (!storageUrl.startsWith('local:') && !storageUrl.startsWith('object:')) return null;
  const relative = storageUrl.slice(storageUrl.indexOf(':') + 1).replace(/\\/g, '/');
  if (!relative || relative.includes('..') || relative.startsWith('/') || relative.includes('\\')) return null;
  return relative;
}

export async function readFolderPhoto(folder: string): Promise<StoredPhoto | null> {
  const relativeFolder = folder.split(path.sep).join('/');
  const cardMatch = new RegExp(`^cards/(${uuid})$`, 'i').exec(relativeFolder);
  if (cardMatch) {
    for (const extension of ['jpg', 'jpeg', 'png', 'webp']) {
      const objectPhoto = storageProvider() === 's3' ? await readPhoto(`object:profile-photos/families/${cardMatch[1]}/card.${extension}`) : null;
      if (objectPhoto) return objectPhoto;
      const localPhoto = await readPhoto(`local:profile-photos/families/${cardMatch[1]}/card.${extension}`);
      if (localPhoto) return localPhoto;
    }
  }
  const destinationFolder = resolveInside(relativeFolder);
  const names = await readdir(destinationFolder).catch(() => []);
  const photo = names.find((name) => name.startsWith('photo.'));
  if (!photo) return null;
  return readPhoto(`local:${relativeFolder}/${photo}`);
}

export async function replaceCardPhoto(familyId: string, mimeType: string, bytes: Buffer): Promise<void> {
  const extension = photoExtension(mimeType, bytes);
  await writePhoto(`cards/${familyId}`, mimeType, bytes);
  await Promise.all(['jpg', 'jpeg', 'png', 'webp'].filter((item) => item !== extension).map(async (item) => {
    await deleteStoredPhoto(`local:profile-photos/families/${familyId}/card.${item}`);
    if (storageProvider() === 's3') await deleteStoredPhoto(`object:profile-photos/families/${familyId}/card.${item}`);
    await unlink(resolveInside(`cards/${familyId}/photo.${item}`)).catch(() => undefined);
  }));
}

export async function deleteStoredPhoto(storageUrl: string | null | undefined): Promise<void> {
  if (!storageUrl) return;
  const relative = storedRelative(storageUrl);
  if (!relative) return;
  if (storageUrl.startsWith('object:')) {
    await objectStore().delete(relative);
    return;
  }
  await unlink(resolveInside(relative)).catch(() => undefined);
}

export async function deleteFolderPhotos(folder: string): Promise<void> {
  const relativeFolder = folder.split(path.sep).join('/');
  const cardMatch = new RegExp(`^cards/(${uuid})$`, 'i').exec(relativeFolder);
  if (cardMatch && storageProvider() === 's3') {
    await Promise.all(['jpg', 'jpeg', 'png', 'webp'].map((extension) => objectStore().delete(`profile-photos/families/${cardMatch[1]}/card.${extension}`).catch(() => undefined)));
  }
  const destinationFolder = resolveInside(relativeFolder);
  const names = await readdir(destinationFolder).catch(() => []);
  await Promise.all(names.filter((name) => name.startsWith('photo.')).map((name) => unlink(path.join(destinationFolder, name)).catch(() => undefined)));
}

function resolveInside(relative: string): string {
  const root = uploadRoot();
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
