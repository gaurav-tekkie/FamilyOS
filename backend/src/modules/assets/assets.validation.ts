import { z } from 'zod';
import { assetStatuses, assetTypes, relationships } from './assets.types.js';

const uuid = z.string().uuid();
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

export const assetListQuerySchema = z.object({
  includeDeleted: z.enum(['true', 'false']).optional(),
  assetType: z.enum(assetTypes).optional(),
  assetStatus: z.enum(assetStatuses).optional(),
});
export const familyAssetParamsSchema = z.object({ familyId: uuid });
export const assetParamsSchema = familyAssetParamsSchema.extend({ assetId: uuid });
export const nomineeParamsSchema = assetParamsSchema.extend({ nomineeId: uuid });

const assetFields = {
  ownerMemberId: uuid.nullable().optional(),
  assetType: z.enum(assetTypes),
  assetName: z.string().trim().min(1).max(255),
  institutionName: z.string().trim().max(255).nullable().optional(),
  assetStatus: z.enum(assetStatuses).nullable().optional(),
  estimatedValue: z.number().min(0).nullable().optional(),
  maturityDate: dateOnly.nullable().optional(),
  renewalDate: dateOnly.nullable().optional(),
  documentAvailable: z.boolean().optional(),
  familyAccessible: z.boolean().optional(),
  visibility: z.enum(['PRIVATE', 'SHARED', 'HOUSEHOLD', 'LEGACY']).optional(),
  sharedWithUserIds: z.array(uuid).optional(),
  sharedEditorIds: z.array(uuid).optional(),
  notes: z.string().nullable().optional(),
  policyNumber: z.string().trim().max(80).nullable().optional(),
  helpline: z.string().trim().max(30).nullable().optional(),
  isCritical: z.boolean().optional(),
};

export const createAssetSchema = z.object(assetFields);
export const updateAssetSchema = z.object({
  ...assetFields,
  assetType: assetFields.assetType.optional(),
  assetName: assetFields.assetName.optional(),
  lastReviewedAt: z.string().datetime().nullable().optional(),
  completenessPercentage: z.number().min(0).max(100).optional(),
}).refine((value) => Object.values(value).some((item) => item !== undefined), { message: 'At least one field is required' });

export const nomineeSchema = z.object({
  nomineeMemberId: uuid.nullable().optional(),
  nomineeName: z.string().trim().max(200).nullable().optional(),
  relationship: z.enum(relationships).nullable().optional(),
  percentageShare: z.number().min(0).max(100).nullable().optional(),
});
