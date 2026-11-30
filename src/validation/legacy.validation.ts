import { z } from 'zod';
import { releaseStatuses } from '../dto/legacy.dto.js';

export const familyParamsSchema = z.object({ familyId: z.string().uuid() });

export const legacyRuleSchema = z.object({
  inactivityDays: z.number().int().min(0).nullable().optional(),
  requiredApprovals: z.number().int().min(0),
  ownerReleaseEnabled: z.boolean(),
  status: z.enum(releaseStatuses),
});
