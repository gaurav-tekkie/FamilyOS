import { z } from 'zod';
import { findingCategories, findingSeverities, findingStatuses } from '../dto/readiness.dto.js';

const uuid = z.string().uuid();
const flag = z.enum(['true', 'false']).optional();

export const familyParamsSchema = z.object({ familyId: uuid });
export const findingParamsSchema = familyParamsSchema.extend({ findingId: uuid });
export const findingListQuerySchema = z.object({
  includeDeleted: flag,
  status: z.enum(findingStatuses).optional(),
  severity: z.enum(findingSeverities).optional(),
});

export const createFindingSchema = z.object({
  severity: z.enum(findingSeverities),
  category: z.enum(findingCategories),
  title: z.string().trim().min(1).max(255),
  finding: z.string().trim().min(1),
  recommendation: z.string().nullable().optional(),
  relatedEntityType: z.string().trim().max(50).nullable().optional(),
  relatedEntityId: uuid.nullable().optional(),
  isActionRequired: z.boolean().optional(),
});

export const updateFindingSchema = createFindingSchema
  .partial()
  .extend({ status: z.enum(findingStatuses).optional() })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'At least one field is required',
  });

export const onboardingSchema = z.object({
  completedPercentage: z.number().min(0).max(100),
});
