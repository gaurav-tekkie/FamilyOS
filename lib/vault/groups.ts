import type { AssetType } from '@/lib/assets/types';
import type { DocumentCategory } from '@/lib/documents/types';

export type VaultGroup = {
  id: string;
  title: string;
  assets: AssetType[];
  documents: DocumentCategory[];
};

export const VAULT_GROUPS: VaultGroup[] = [
  { id: 'bank', title: 'Bank accounts', assets: ['BANK_ACCOUNT'], documents: ['BANKING'] },
  { id: 'insurance', title: 'Insurance', assets: ['INSURANCE'], documents: ['INSURANCE'] },
  { id: 'property', title: 'Loans & property', assets: ['LOAN', 'PROPERTY'], documents: ['PROPERTY'] },
  { id: 'vehicles', title: 'Vehicles', assets: [], documents: ['VEHICLE'] },
  { id: 'identity', title: 'Identity', assets: [], documents: ['IDENTITY'] },
  { id: 'legal', title: 'Legal', assets: [], documents: ['LEGAL'] },
  { id: 'medical', title: 'Medical', assets: [], documents: ['MEDICAL'] },
  { id: 'education', title: 'Education', assets: [], documents: ['EDUCATION'] },
  { id: 'keys', title: 'Keys & valuables', assets: ['EMERGENCY_INFO', 'GOLD'], documents: [] },
  { id: 'other', title: 'Other records', assets: ['INVESTMENT', 'DOCUMENT', 'OTHER'], documents: ['OTHER'] },
];

export const documentChoices = VAULT_GROUPS.flatMap((group) =>
  group.documents.map((documentType) => ({ title: group.title, documentType })),
);

export function documentTypeForAsset(assetType: AssetType): DocumentCategory {
  if (assetType === 'BANK_ACCOUNT') return 'BANKING';
  if (assetType === 'INSURANCE') return 'INSURANCE';
  if (assetType === 'LOAN' || assetType === 'PROPERTY') return 'PROPERTY';
  return 'OTHER';
}

export function documentGroupTitle(type: DocumentCategory | null | undefined): string {
  return documentChoices.find((choice) => choice.documentType === type)?.title ?? 'Other records';
}

export function vaultGroupIdForAsset(assetType: string): string {
  return VAULT_GROUPS.find((group) => group.assets.includes(assetType as AssetType))?.id ?? 'other';
}

export function vaultGroupIdForDocument(documentType: string | null | undefined): string {
  const type = (documentType ?? 'OTHER') as DocumentCategory;
  return VAULT_GROUPS.find((group) => group.documents.includes(type))?.id ?? 'other';
}

export function vaultGroup(id: string | undefined): VaultGroup | null {
  if (!id || id === 'all') return null;
  return VAULT_GROUPS.find((group) => group.id === id) ?? null;
}
