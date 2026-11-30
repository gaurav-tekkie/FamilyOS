import type { PickedFile } from '@/lib/documents/types';

export type PickedFileReaders = {
  bytes: (uri: string) => Promise<Uint8Array>;
  base64: (uri: string) => Promise<string>;
  fetchBytes: (uri: string) => Promise<Uint8Array>;
};

export async function readPickedBytes(picked: PickedFile, readers: PickedFileReaders): Promise<Uint8Array> {
  if (picked.file) return bytesFrom(await picked.file.arrayBuffer());
  if (/^(https?:|blob:|data:)/.test(picked.uri)) return readers.fetchBytes(picked.uri);
  try {
    const raw = await readers.bytes(picked.uri);
    if (raw.byteLength) return raw.slice();
  } catch {
    // Picker URIs can be read as base64 when a direct byte read is refused.
  }
  try {
    return base64ToBytes(await readers.base64(picked.uri));
  } catch {
    throw unreadable();
  }
}

export function bytesFrom(buffer: ArrayBuffer): Uint8Array {
  const bytes = new Uint8Array(buffer);
  if (!bytes.byteLength) throw unreadable();
  return bytes;
}

export function base64ToBytes(value: string): Uint8Array {
  const binary = globalThis.atob(value);
  if (!binary.length) throw unreadable();
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function unreadable(): Error {
  return new Error('Could not read the selected file');
}
