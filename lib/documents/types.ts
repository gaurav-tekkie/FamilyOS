export const documentCategories = [
  'INSURANCE',
  'PROPERTY',
  'IDENTITY',
  'BANKING',
  'LEGAL',
  'VEHICLE',
  'MEDICAL',
  'EDUCATION',
  'OTHER',
] as const;

export type DocumentCategory = (typeof documentCategories)[number];

export type VaultDocument = {
  id: string;
  familyId: string;
  assetId: string | null;
  ownerMemberId: string | null;
  createdByUserId: string | null;
  createdByName: string | null;
  visibility: 'PRIVATE' | 'SHARED' | 'HOUSEHOLD' | 'LEGACY';
  uploadedById: string | null;
  documentType: DocumentCategory | null;
  fileName: string;
  originalFileName: string;
  storageUrl: string;
  mimeType: string | null;
  fileSizeBytes: number | null;
  expiryDate: string | null;
  isSharedWithFamily: boolean;
  isDeleted: boolean;
  lastReviewedAt: string | null;
  createdAt: string | null;
  uploadedAt: string | null;
};

export type DocumentInput = {
  fileName: string;
  documentType?: DocumentCategory | null;
  expiryDate?: string | null;
  isSharedWithFamily?: boolean;
  assetId?: string | null;
};

export type DocumentPatch = {
  fileName?: string;
  documentType?: DocumentCategory | null;
  expiryDate?: string | null;
  isSharedWithFamily?: boolean;
  ownerMemberId?: string | null;
  lastReviewedAt?: string | null;
};

export type PickedFile = {
  uri: string;
  name: string;
  mimeType?: string | null;
  file?: File;
  base64?: string | null;
};
