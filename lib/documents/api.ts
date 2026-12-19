import { Platform } from 'react-native';
import { File, Paths, UploadType } from 'expo-file-system';
import { EncodingType, readAsStringAsync } from 'expo-file-system/legacy';

import { showDocument } from '@/components/documents/DocumentViewer';
import { apiBaseUrl } from '@/lib/api/config';
import { api, ApiError, refreshAccessToken } from '@/lib/api/client';
import { readSession } from '@/lib/auth/storage';
import { readPickedBytes } from '@/lib/documents/read-picked';
import type { DocumentInput, DocumentPatch, PickedFile, VaultDocument } from '@/lib/documents/types';

export function listDocuments(documentType?: string, includeDeleted = false): Promise<VaultDocument[]> {
  const params = new URLSearchParams();
  if (documentType) params.set('documentType', documentType);
  if (includeDeleted) params.set('includeDeleted', 'true');
  const query = params.size ? `?${params.toString()}` : '';
  return api<VaultDocument[]>(`/documents${query}`);
}

export function getDocument(id: string): Promise<VaultDocument> {
  return api<VaultDocument>(`/documents/${id}`);
}

export function createDocument(input: DocumentInput): Promise<VaultDocument> {
  return api<VaultDocument>('/documents', { method: 'POST', body: input });
}

export function updateDocument(id: string, input: DocumentPatch): Promise<VaultDocument> {
  return api<VaultDocument>(`/documents/${id}`, { method: 'PATCH', body: input });
}

export function deleteDocument(id: string): Promise<void> {
  return api<void>(`/documents/${id}`, { method: 'DELETE' });
}

export function restoreDocument(id: string): Promise<VaultDocument> {
  return api<VaultDocument>(`/documents/${id}/restore`, { method: 'POST' });
}

export function purgeDocument(id: string): Promise<void> {
  return api<void>(`/documents/${id}/purge`, { method: 'POST' });
}

export async function filePickedDocument(
  picked: PickedFile,
  documentType: DocumentInput['documentType'],
  isSharedWithFamily = false,
  asset?: { id: string; name: string },
): Promise<VaultDocument> {
  const created = await createDocument({
    fileName: asset?.name ?? (picked.name.replace(/\.[^.]+$/, '') || picked.name),
    documentType,
    isSharedWithFamily,
    assetId: asset?.id ?? null,
  });
  try {
    return await uploadDocument(created.id, picked);
  } catch (cause) {
    await deleteDocument(created.id).catch(() => undefined);
    throw cause;
  }
}

export async function uploadDocument(id: string, picked: PickedFile): Promise<VaultDocument> {
  if (Platform.OS !== 'web' && !picked.file) {
    try {
      return await uploadWithFile(id, picked);
    } catch (cause) {
      if (cannotReadForUpload(cause)) return uploadFromDeviceUri(id, picked);
      if (!(cause instanceof ApiError) || cause.status !== 400 || !/choose a file/i.test(cause.message)) throw cause;
    }
  }
  const bytes = await readPickedBytes(picked, {
    bytes: async (uri) => new File(uri).bytes(),
    base64: async (uri) => {
      try {
        return await new File(uri).base64();
      } catch {
        return readAsStringAsync(uri, { encoding: EncodingType.Base64 });
      }
    },
    fetchBytes: async (uri) => {
      const response = await fetch(uri);
      if (!response.ok) throw new Error('Could not read the selected file');
      return new Uint8Array(await response.arrayBuffer());
    },
  });
  const response = await authorized(`/documents/${id}/upload`, {
    method: 'POST',
    body: formFile(picked.name || 'document', picked.mimeType ?? 'application/octet-stream', bytes),
  });
  if (!response.ok) throw await errorFrom(response);
  return (await response.json()) as VaultDocument;
}

function cannotReadForUpload(cause: unknown): boolean {
  const message = cause instanceof Error ? cause.message : '';
  return /missing ['"]?read['"]? permission/i.test(message);
}

async function uploadFromDeviceUri(id: string, picked: PickedFile, retry = true): Promise<VaultDocument> {
  const session = await readSession();
  const body = new FormData();
  body.append('file', {
    uri: picked.uri,
    name: picked.name || 'document',
    type: picked.mimeType ?? 'application/octet-stream',
  } as unknown as Blob);
  const result = await sendFilePart(`${apiBaseUrl}/documents/${id}/upload`, body, session?.accessToken);
  if (result.status === 401 && retry) {
    const token = await refreshAccessToken();
    if (token) return uploadFromDeviceUri(id, picked, false);
  }
  if (result.status < 200 || result.status >= 300) {
    const payload = JSON.parse(result.text || '{}') as { title?: string; detail?: string };
    throw new ApiError(result.status, payload.title ?? 'Request failed', payload.detail);
  }
  return JSON.parse(result.text) as VaultDocument;
}

function sendFilePart(url: string, body: FormData, token?: string): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open('POST', url);
    request.setRequestHeader('accept', 'application/json');
    if (token) request.setRequestHeader('authorization', `Bearer ${token}`);
    request.onload = () => resolve({ status: request.status, text: request.responseText });
    request.onerror = () => reject(new Error('Could not upload the selected file'));
    request.send(body);
  });
}

async function uploadWithFile(id: string, picked: PickedFile, retry = true): Promise<VaultDocument> {
  const session = await readSession();
  const result = await new File(picked.uri).upload(`${apiBaseUrl}/documents/${id}/upload`, {
    httpMethod: 'POST',
    uploadType: UploadType.MULTIPART,
    fieldName: 'file',
    mimeType: picked.mimeType ?? 'application/octet-stream',
    headers: {
      accept: 'application/json',
      ...(session ? { authorization: `Bearer ${session.accessToken}` } : {}),
    },
  });
  if (result.status === 401 && retry) {
    const token = await refreshAccessToken();
    if (token) return uploadWithFile(id, picked, false);
  }
  if (result.status < 200 || result.status >= 300) {
    const payload = JSON.parse(result.body || '{}') as { title?: string; detail?: string };
    throw new ApiError(result.status, payload.title ?? 'Request failed', payload.detail);
  }
  return JSON.parse(result.body) as VaultDocument;
}

export async function downloadDocument(document: VaultDocument): Promise<void> {
  const fileName = safeFileName(document.originalFileName || document.fileName);
  const mimeType = mimeFor(fileName, null, document.mimeType);
  if (Platform.OS === 'web') {
    const response = await authorized(`/documents/${document.id}/download`, { method: 'GET' });
    if (!response.ok) throw await errorFrom(response);
    const blob = await response.blob();
    const url = URL.createObjectURL(new Blob([blob], { type: mimeType }));
    const opened = window.open(url, '_blank', 'noopener');
    if (!opened) window.location.assign(url);
    return;
  }
  const file = await downloadToCache(document, fileName);
  if (mimeType.startsWith('image/')) {
    showDocument({ uri: file.uri, name: document.fileName, mimeType });
    return;
  }
  await file.preview();
}

async function downloadToCache(document: VaultDocument, fileName: string, retry = true): Promise<File> {
  const session = await readSession();
  const destination = new File(Paths.cache, `${Date.now()}-${fileName}`);
  try {
    return await File.downloadFileAsync(`${apiBaseUrl}/documents/${document.id}/download`, destination, {
      headers: {
        accept: '*/*',
        ...(session ? { authorization: `Bearer ${session.accessToken}` } : {}),
      },
    });
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : '';
    if (retry && message.includes('401')) {
      const token = await refreshAccessToken();
      if (token) return downloadToCache(document, fileName, false);
    }
    if (message) throw new ApiError(message.includes('401') ? 401 : 400, 'Request failed', 'Could not open this document');
    throw cause;
  }
}

export function isMissingFamily(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

async function authorized(path: string, init: RequestInit, retry = true): Promise<Response> {
  const headers = new Headers(init.headers);
  const session = await readSession();
  if (session) headers.set('authorization', `Bearer ${session.accessToken}`);
  const response = await fetch(`${apiBaseUrl}${path}`, { ...init, headers });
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

function formFile(name: string, mimeType: string, bytes: Uint8Array): FormData {
  const body = new FormData();
  if (Platform.OS === 'web') {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    body.append('file', new globalThis.File([copy.buffer], name, { type: mimeType }), name);
    return body;
  }
  body.append('file', { name, type: mimeType, bytes: () => bytes } as unknown as Blob);
  return body;
}

function mimeFor(name: string, header: string | null, stored: string | null): string {
  if (stored && stored !== 'application/octet-stream') return stored;
  const fromHeader = header?.split(';')[0]?.trim();
  if (fromHeader && fromHeader !== 'application/octet-stream' && fromHeader !== 'application/json') return fromHeader;
  const extension = name.split('.').pop()?.toLowerCase();
  const known: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    gif: 'image/gif',
    heic: 'image/heic',
    txt: 'text/plain',
  };
  return (extension && known[extension]) || stored || 'application/octet-stream';
}

function safeFileName(name: string): string {
  const cleaned = name.replace(/[^A-Za-z0-9._-]/g, '_');
  return cleaned && cleaned !== '.' && cleaned !== '..' ? cleaned : 'document';
}
