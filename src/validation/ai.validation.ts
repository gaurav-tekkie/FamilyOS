import { z } from 'zod';

export const familyParamsSchema = z.object({ familyId: z.string().uuid() });

export const askSchema = z.object({
  query: z.string().trim().min(1),
  topic: z.string().trim().min(1).nullable().optional(),
});
