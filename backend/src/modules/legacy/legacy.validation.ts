import { z } from 'zod';
import { releaseStatuses } from './legacy.types.js';

export const familyParamsSchema = z.object({ familyId: z.string().uuid() });
export const legacyRuleSchema = z.object({
  inactivityDays: z.number().int().min(0).nullable().optional(),
  requiredApprovals: z.number().int().min(0),
  ownerReleaseEnabled: z.boolean(),
  status: z.enum(releaseStatuses),
});

export const updateLegacyRuleSchema = legacyRuleSchema.partial().refine(
  (value) => Object.values(value).some((item) => item !== undefined),
  { message: 'At least one field is required' },
);
