export function vaultGroupForAsset(assetType: string): string {
  switch (assetType) {
    case 'BANK_ACCOUNT': return 'bank';
    case 'INSURANCE': return 'insurance';
    case 'LOAN':
    case 'PROPERTY': return 'property';
    case 'EMERGENCY_INFO':
    case 'GOLD': return 'keys';
    default: return 'other';
  }
}

export function vaultGroupForDocument(documentType: string | null): string {
  switch (documentType) {
    case 'INSURANCE': return 'insurance';
    case 'PROPERTY': return 'property';
    case 'IDENTITY': return 'identity';
    case 'BANKING': return 'bank';
    case 'LEGAL': return 'legal';
    case 'VEHICLE': return 'vehicles';
    case 'MEDICAL': return 'medical';
    case 'EDUCATION': return 'education';
    default: return 'other';
  }
}
