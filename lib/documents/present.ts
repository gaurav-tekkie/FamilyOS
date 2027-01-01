import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

import { stitchColors } from '@/constants/stitch';
import type { VaultDocument } from '@/lib/documents/types';
import { documentGroupTitle } from '@/lib/vault/groups';

const DAY = 24 * 60 * 60 * 1000;

export function hasFile(document: { storageUrl?: string | null }): boolean {
  const storageUrl = document.storageUrl ?? '';
  return storageUrl.startsWith('local:') || storageUrl.startsWith('object:') || /^https?:\/\//i.test(storageUrl);
}

export function needsAttention(document: { storageUrl?: string | null; expiryDate?: string | null }): boolean {
  if (!hasFile(document)) return true;
  if (!document.expiryDate) return false;
  const expiry = new Date(`${document.expiryDate}T00:00:00`);
  return expiry.getTime() - Date.now() <= 30 * DAY;
}

export function documentMeta(document: VaultDocument): string {
  return documentGroupTitle(document.documentType);
}

export function documentDetail(document: VaultDocument): string {
  const shared = document.isSharedWithFamily ? 'Shared' : 'Private';
  if (!hasFile(document)) return `${shared} • Waiting for a file`;
  if (document.expiryDate && needsAttention(document)) return `${shared} • Expires ${document.expiryDate}`;
  return `${shared} • ${document.originalFileName}`;
}

export function documentIcon(document: VaultDocument): {
  ios: SFSymbol;
  android: AndroidSymbol;
  background: string;
  color: string;
} {
  if (document.documentType === 'INSURANCE') {
    return {
      ios: 'checkmark.shield',
      android: 'verified_user',
      background: stitchColors.secondaryFixed,
      color: stitchColors.secondary,
    };
  }
  if (needsAttention(document)) {
    return {
      ios: 'exclamationmark.triangle',
      android: 'warning',
      background: stitchColors.secondaryFixed,
      color: stitchColors.secondary,
    };
  }
  return {
    ios: 'doc.text',
    android: 'description',
    background: stitchColors.surfaceContainerHigh,
    color: stitchColors.primary,
  };
}
