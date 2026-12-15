import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

import type { AssetType } from '@/lib/assets/types';
import type { DocumentCategory } from '@/lib/documents/types';
import { VAULT_GROUPS, type VaultGroup } from '@/lib/vault/groups';

export type QuickAddChoice = {
  id: string;
  label: string;
  ios: SFSymbol;
  android: AndroidSymbol;
  warm: boolean;
} & (
  | { kind: 'asset'; assetType: AssetType }
  | { kind: 'document'; documentType: DocumentCategory }
);

const ASSETS: Record<AssetType, Omit<QuickAddChoice, 'id' | 'kind' | 'assetType'>> = {
  BANK_ACCOUNT: { label: 'Bank account', ios: 'building.columns', android: 'account_balance', warm: false },
  INVESTMENT: { label: 'Investment', ios: 'chart.line.uptrend.xyaxis', android: 'monitoring', warm: false },
  INSURANCE: { label: 'Insurance', ios: 'checkmark.shield', android: 'verified_user', warm: true },
  LOAN: { label: 'Loan', ios: 'banknote', android: 'payments', warm: false },
  PROPERTY: { label: 'Property', ios: 'house', android: 'home', warm: false },
  GOLD: { label: 'Gold', ios: 'circle.hexagongrid', android: 'diamond', warm: true },
  DOCUMENT: { label: 'Document record', ios: 'doc.text', android: 'description', warm: true },
  EMERGENCY_INFO: { label: 'Key or locker', ios: 'key', android: 'key', warm: false },
  OTHER: { label: 'Other asset', ios: 'square.grid.2x2', android: 'category', warm: false },
};

const DOCUMENTS: Record<DocumentCategory, Omit<QuickAddChoice, 'id' | 'kind' | 'documentType'>> = {
  BANKING: { label: 'Banking document', ios: 'doc.text', android: 'description', warm: false },
  INSURANCE: { label: 'Insurance document', ios: 'doc.text', android: 'description', warm: true },
  PROPERTY: { label: 'Property document', ios: 'doc.text', android: 'description', warm: false },
  IDENTITY: { label: 'Identity', ios: 'person.text.rectangle', android: 'badge', warm: false },
  LEGAL: { label: 'Legal', ios: 'checkmark.seal', android: 'gavel', warm: true },
  VEHICLE: { label: 'Vehicle', ios: 'car', android: 'directions_car', warm: false },
  MEDICAL: { label: 'Medical', ios: 'cross.case', android: 'medical_services', warm: true },
  EDUCATION: { label: 'Education', ios: 'book', android: 'school', warm: false },
  OTHER: { label: 'Other document', ios: 'doc', android: 'draft', warm: false },
};

export function assetKindLabel(assetType: AssetType): string {
  return ASSETS[assetType].label;
}

export function documentKindLabel(documentType: DocumentCategory): string {
  return DOCUMENTS[documentType].label;
}

export function quickAddChoices(group?: VaultGroup | null): QuickAddChoice[] {
  const groups = group ? [group] : VAULT_GROUPS;
  const choices: QuickAddChoice[] = [];
  for (const item of groups) {
    for (const assetType of item.assets) {
      choices.push({ id: `asset:${assetType}`, kind: 'asset', assetType, ...ASSETS[assetType] });
    }
    for (const documentType of item.documents) {
      choices.push({ id: `document:${documentType}`, kind: 'document', documentType, ...DOCUMENTS[documentType] });
    }
  }
  return choices;
}

export function optionalDate(value: string | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : 'invalid';
}
