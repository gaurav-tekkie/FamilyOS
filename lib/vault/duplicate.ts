import { showAlert } from '@/lib/ui/alert';

import type { AssetType, FinancialAsset } from '@/lib/assets/types';
import type { DocumentCategory, VaultDocument } from '@/lib/documents/types';

export function sameVaultName(left: string, right: string): boolean {
  return left.trim().toLocaleLowerCase() === right.trim().toLocaleLowerCase();
}

export function duplicateAsset(
  assets: FinancialAsset[],
  draft: { assetName: string; assetType: AssetType },
  exceptId?: string,
): FinancialAsset | undefined {
  const name = draft.assetName.trim();
  if (!name) return undefined;
  return assets.find((asset) => (
    !asset.isDeleted
    && asset.id !== exceptId
    && asset.assetType === draft.assetType
    && sameVaultName(asset.assetName, name)
  ));
}

export function duplicateDocument(
  documents: VaultDocument[],
  draft: { fileName: string; documentType: DocumentCategory },
  exceptId?: string,
): VaultDocument | undefined {
  const name = draft.fileName.trim();
  if (!name) return undefined;
  return documents.find((document) => (
    !document.isDeleted
    && document.id !== exceptId
    && (document.documentType ?? 'OTHER') === draft.documentType
    && sameVaultName(document.fileName, name)
  ));
}

export function confirmDuplicateSave(name: string, category: string): Promise<boolean> {
  const title = name.trim();
  return new Promise((resolve) => {
    showAlert(
      `${title} is already saved`,
      `${title} is already in ${category}. Save another one?`,
      [
        { text: 'Go back', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Save another', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
