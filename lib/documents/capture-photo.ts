import * as ImagePicker from 'expo-image-picker';

import { ApiError } from '@/lib/api/client';
import type { PickedFile } from '@/lib/documents/types';

export async function captureDocumentPhoto(): Promise<PickedFile | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new ApiError(403, 'Forbidden', 'Allow camera access to photograph a document.');
  }
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'],
    quality: 0.7,
  });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  const mimeType = asset.mimeType === 'image/jpg' ? 'image/jpeg' : (asset.mimeType ?? 'image/jpeg');
  return {
    uri: asset.uri,
    name: asset.fileName ?? `document-${Date.now()}.jpg`,
    mimeType,
    file: asset.file,
    base64: asset.base64,
  };
}
