import { Alert } from 'react-native';
import { router } from 'expo-router';

import { ApiError } from '@/lib/api/client';
import type { AskCitation } from '@/lib/ai/api';
import { getAsset } from '@/lib/assets/api';
import * as documentApi from '@/lib/documents/api';

export class MissingRecordError extends Error {
  constructor() {
    super('This record was removed.');
    this.name = 'MissingRecordError';
  }
}

export async function openCitation(citation: AskCitation): Promise<void> {
  if (citation.entityType === 'DOCUMENT') {
    try {
      const document = await documentApi.getDocument(citation.entityId);
      await documentApi.downloadDocument(document);
    } catch (cause) {
      if (!(cause instanceof ApiError) || cause.status !== 404 || !citation.vaultGroupId) throw cause;
      openVaultGroup(citation.vaultGroupId);
    }
    return;
  }
  if (citation.entityType === 'ASSET') {
    try {
      const asset = await getAsset(citation.entityId);
      if (asset.assetType === 'EMERGENCY_INFO') {
        Alert.alert(asset.assetName, asset.notes?.trim() || 'No details are saved on this record.');
        return;
      }
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 404) throw new MissingRecordError();
      throw cause;
    }
    if (citation.vaultGroupId) {
      router.push({ pathname: '/vault-category', params: { id: citation.vaultGroupId } });
    }
    return;
  }
  if (citation.entityType === 'INSTRUCTION' || citation.entityType === 'LEGACY') {
    router.push('/legacy');
    return;
  }
  if (citation.entityType === 'READINESS') {
    Alert.alert(citation.title, citation.detail ?? 'No readiness score is saved.');
    return;
  }
  if (citation.entityType === 'EMERGENCY_CONTACT' || citation.entityType === 'FAMILY_MEMBER') {
    Alert.alert(citation.title, [citation.detail, citation.phone].filter(Boolean).join('\n') || 'No phone number is saved.');
    return;
  }
  router.push('/family');
}

export async function openDocument(id: string): Promise<void> {
  const document = await documentApi.getDocument(id);
  await documentApi.downloadDocument(document);
}

export function openVaultGroup(id: string) {
  router.push({ pathname: '/vault-category', params: { id } });
}
