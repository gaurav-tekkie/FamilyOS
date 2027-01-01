import * as ImagePicker from 'expo-image-picker';
import { File as ExpoFile, Paths } from 'expo-file-system';
import { EncodingType, readAsStringAsync } from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { apiBaseUrl } from '@/lib/api/config';
import { ApiError, refreshAccessToken } from '@/lib/api/client';
import { readSession } from '@/lib/auth/storage';
import type { PickedFile } from '@/lib/documents/types';
import type { AuthUser } from '@/lib/auth/types';
import type { FamilyMemberRecord } from '@/lib/family/types';

export async function pickPhoto(): Promise<PickedFile | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
    base64: true,
  });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  const mimeType = asset.mimeType === 'image/jpg' ? 'image/jpeg' : (asset.mimeType ?? 'image/jpeg');
  const name = asset.fileName ?? (mimeType === 'image/png' ? 'photo.png' : mimeType === 'image/webp' ? 'photo.webp' : 'photo.jpg');
  return { uri: asset.uri, name, mimeType, file: asset.file, base64: asset.base64 };
}

export async function uploadMemberPhoto(id: string, photo: PickedFile): Promise<{ member: FamilyMemberRecord; previewUri: string }> {
  const prepared = await preparePhoto(photo);
  const member = await sendPhoto<FamilyMemberRecord>(`/families/members/${id}/photo`, prepared);
  invalidatePhoto(`/families/members/${id}/photo`);
  return { member, previewUri: prepared.previewUri };
}

export async function uploadProfilePhoto(photo: PickedFile): Promise<{ user: AuthUser; previewUri: string }> {
  const prepared = await preparePhoto(photo);
  const user = await sendPhoto<AuthUser>('/auth/me/photo', prepared);
  invalidatePhoto('/auth/me/photo');
  return { user, previewUri: prepared.previewUri };
}

export async function deleteProfilePhoto(): Promise<void> {
  const response = await authorized('/auth/me/photo', { method: 'DELETE' });
  if (!response.ok && response.status !== 204) throw await errorFrom(response);
  invalidatePhoto('/auth/me/photo');
}

export async function deleteMemberPhoto(id: string): Promise<void> {
  const response = await authorized(`/families/members/${id}/photo`, { method: 'DELETE' });
  if (!response.ok && response.status !== 204) throw await errorFrom(response);
  invalidatePhoto(`/families/members/${id}/photo`);
}

export async function profilePhotoUri(cacheKey: string): Promise<string | null> {
  return cachedPhoto('/auth/me/photo', `profile-${cacheKey}`);
}

const photoCache = new Map<string, Promise<string | null>>();

function cachedPhoto(path: string, name: string): Promise<string | null> {
  const key = `${path}::${name}`;
  const existing = photoCache.get(key);
  if (existing) return existing;
  const pending = loadPhoto(path, name).catch((error: unknown) => {
    photoCache.delete(key);
    throw error;
  });
  photoCache.set(key, pending);
  return pending;
}

function invalidatePhoto(path: string) {
  for (const key of photoCache.keys()) {
    if (key.startsWith(`${path}::`)) photoCache.delete(key);
  }
}

export async function uploadFamilyPhoto(photo: PickedFile): Promise<string> {
  const prepared = await preparePhoto(photo);
  await sendPhoto<void>(`/families/current/card-photo`, prepared);
  invalidatePhoto('/families/current/card-photo');
  return prepared.previewUri;
}

export async function familyPhotoUri(): Promise<string | null> {
  return cachedPhoto('/families/current/card-photo', 'family-card');
}

export async function memberPhotoUri(member: FamilyMemberRecord): Promise<string | null> {
  if (!member.photoUrl) return null;
  if (member.photoUrl.startsWith('http') || member.photoUrl.startsWith('data:')) return member.photoUrl;
  return cachedPhoto(`/families/members/${member.id}/photo`, `${member.id}-${member.updatedAt}`);
}

type PreparedPhoto = {
  name: string;
  mimeType: string;
  bytes: Uint8Array;
  previewUri: string;
};

async function preparePhoto(photo: PickedFile): Promise<PreparedPhoto> {
  const bytes = await readPhotoBytes(photo);
  if (bytes.byteLength > 5 * 1024 * 1024) {
    throw new ApiError(400, 'Bad Request', 'Photo must be 5 MB or smaller');
  }
  const mimeType = photo.mimeType ?? 'image/jpeg';
  return {
    name: photo.name || 'photo.jpg',
    mimeType,
    bytes,
    previewUri: `data:${mimeType};base64,${bytesToBase64(bytes)}`,
  };
}

async function sendPhoto<T>(path: string, photo: PreparedPhoto): Promise<T> {
  const response = await authorized(path, { method: 'POST', body: () => formBody(photo) });
  if (response.status === 204) return undefined as T;
  if (!response.ok) throw await errorFrom(response);
  return (await response.json()) as T;
}

function formBody(photo: PreparedPhoto): FormData {
  const body = new FormData();
  if (Platform.OS === 'web') {
    const copy = new Uint8Array(photo.bytes.byteLength);
    copy.set(photo.bytes);
    body.append('file', new globalThis.File([copy.buffer], photo.name, { type: photo.mimeType }), photo.name);
    return body;
  }
  // Expo fetch accepts file bytes. A { uri, name, type } part throws "Unsupported FormDataPart implementation".
  body.append('file', { name: photo.name, type: photo.mimeType, bytes: () => photo.bytes } as unknown as Blob);
  return body;
}

async function readPhotoBytes(photo: PickedFile): Promise<Uint8Array> {
  if (photo.base64) return base64ToBytes(photo.base64);
  if (photo.file) return bytesFrom(await photo.file.arrayBuffer());
  if (Platform.OS === 'web' || photo.uri.startsWith('blob:') || photo.uri.startsWith('data:')) {
    const response = await fetch(photo.uri);
    if (!response.ok) throw unreadable();
    return bytesFrom(await response.arrayBuffer());
  }
  try {
    const current = new ExpoFile(photo.uri);
    if (current.exists) {
      const raw = await current.bytes();
      if (!raw.byteLength) throw unreadable();
      return raw.slice();
    }
  } catch {
    // Some picker URIs cannot be opened as files until they are read through the legacy API.
  }
  try {
    return base64ToBytes(await readAsStringAsync(photo.uri, { encoding: EncodingType.Base64 }));
  } catch {
    const response = await fetch(photo.uri);
    if (!response.ok) throw unreadable();
    return bytesFrom(await response.arrayBuffer());
  }
}

function bytesFrom(buffer: ArrayBuffer): Uint8Array {
  const bytes = new Uint8Array(buffer);
  if (bytes.byteLength === 0) throw unreadable();
  return bytes;
}

function unreadable(): ApiError {
  return new ApiError(400, 'Bad Request', 'Could not read the selected photo');
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return globalThis.btoa(binary);
}

function base64ToBytes(value: string): Uint8Array {
  const binary = globalThis.atob(value);
  if (!binary.length) throw unreadable();
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function loadPhoto(path: string, name: string): Promise<string | null> {
  const response = await authorized(path, { method: 'GET' });
  if (response.status === 404) return null;
  if (!response.ok) throw await errorFrom(response);
  const bytes = new Uint8Array(await response.arrayBuffer());
  const mime = response.headers.get('content-type')?.split(';')[0] ?? 'image/jpeg';
  if (Platform.OS === 'web') {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    return URL.createObjectURL(new Blob([copy.buffer], { type: mime }));
  }
  const extension = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';
  const destination = new ExpoFile(Paths.cache, `${name}-${Date.now()}.${extension}`);
  destination.create();
  await destination.write(bytes);
  return destination.uri;
}

async function authorized(path: string, init: { method: string; body?: FormData | (() => FormData) }, retry = true): Promise<Response> {
  const headers: Record<string, string> = { accept: 'application/json' };
  const session = await readSession();
  if (session) headers.authorization = `Bearer ${session.accessToken}`;
  const body = typeof init.body === 'function' ? init.body() : init.body;
  const response = await fetch(`${apiBaseUrl}${path}`, { method: init.method, headers, body, cache: 'no-store' });
  if (response.status === 401 && retry) {
    const token = await refreshAccessToken();
    if (token) return authorized(path, init, false);
  }
  return response;
}

async function errorFrom(response: Response): Promise<ApiError> {
  const payload = (await response.json().catch(() => null)) as { title?: string; detail?: string } | null;
  return new ApiError(response.status, payload?.title ?? 'Request failed', payload?.detail);
}
