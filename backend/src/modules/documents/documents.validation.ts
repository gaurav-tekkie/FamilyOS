import { z } from 'zod';
import { documentCategories } from './documents.types.js';

const uuid = z.string().uuid();
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

export const documentListQuerySchema = z.object({
  includeDeleted: z.enum(['true', 'false']).optional(),
  documentType: z.enum(documentCategories).optional(),
});
export const familyDocumentParamsSchema = z.object({ familyId: uuid });
export const documentParamsSchema = familyDocumentParamsSchema.extend({ documentId: uuid });

export const createDocumentSchema = z.object({
  fileName: z.string().trim().min(1).max(500),
  originalFileName: z.string().trim().min(1).max(500).optional(),
  storageUrl: z.string().trim().min(1),
  mimeType: z.string().trim().max(100).nullable().optional(),
  fileSizeBytes: z.number().int().min(0).nullable().optional(),
  assetId: uuid.nullable().optional(),
  ownerMemberId: uuid.nullable().optional(),
  documentType: z.enum(documentCategories).nullable().optional(),
  expiryDate: dateOnly.nullable().optional(),
  isSharedWithFamily: z.boolean().optional(),
  visibility: z.enum(['PRIVATE', 'SHARED', 'HOUSEHOLD', 'LEGACY']).optional(),
  sharedWithUserIds: z.array(uuid).optional(),
  sharedEditorIds: z.array(uuid).optional(),
});

export const updateDocumentSchema = z.object({
  fileName: z.string().trim().min(1).max(500).optional(),
  ownerMemberId: uuid.nullable().optional(),
  documentType: z.enum(documentCategories).nullable().optional(),
  expiryDate: dateOnly.nullable().optional(),
  isSharedWithFamily: z.boolean().optional(),
  visibility: z.enum(['PRIVATE', 'SHARED', 'HOUSEHOLD', 'LEGACY']).optional(),
  sharedWithUserIds: z.array(uuid).optional(),
  sharedEditorIds: z.array(uuid).optional(),
  lastReviewedAt: z.string().datetime().nullable().optional(),
}).refine((value) => Object.values(value).some((item) => item !== undefined), { message: 'At least one field is required' });
