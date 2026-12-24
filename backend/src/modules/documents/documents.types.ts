export const documentCategories = ['INSURANCE', 'PROPERTY', 'IDENTITY', 'BANKING', 'LEGAL', 'VEHICLE', 'MEDICAL', 'EDUCATION', 'OTHER'] as const;

export type DocumentResponse = {
  id: string;
  familyId: string;
  assetId: string | null;
  ownerMemberId: string | null;
  createdByUserId: string | null;
  createdByName: string | null;
  uploadedById: string | null;
  documentType: (typeof documentCategories)[number] | null;
  fileName: string;
  originalFileName: string;
  storageUrl: string;
  mimeType: string | null;
  fileSizeBytes: number | null;
  expiryDate: string | null;
  isSharedWithFamily: boolean;
  visibility: 'PRIVATE' | 'SHARED' | 'HOUSEHOLD' | 'LEGACY';
  sharedWith: { userId: string; canEdit: boolean }[];
  isDeleted: boolean;
  lastReviewedAt: string | null;
  createdAt: string | null;
  uploadedAt: string | null;
};

export type DocumentCreate = {
  fileName: string;
  originalFileName?: string;
  storageUrl?: string;
  mimeType?: string | null;
  fileSizeBytes?: number | null;
  assetId?: string | null;
  ownerMemberId?: string | null;
  documentType?: DocumentResponse['documentType'];
  expiryDate?: string | null;
  isSharedWithFamily?: boolean;
  visibility?: Exclude<DocumentResponse['visibility'], 'LEGACY'>;
  sharedWithUserIds?: string[];
  sharedEditorIds?: string[];
};

export type DocumentUpdate = {
  fileName?: string;
  ownerMemberId?: string | null;
  documentType?: DocumentResponse['documentType'];
  expiryDate?: string | null;
  isSharedWithFamily?: boolean;
  visibility?: Exclude<DocumentResponse['visibility'], 'LEGACY'>;
  sharedWithUserIds?: string[];
  sharedEditorIds?: string[];
  lastReviewedAt?: string | null;
};
