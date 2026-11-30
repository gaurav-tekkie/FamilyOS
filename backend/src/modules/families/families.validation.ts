import { z } from 'zod';

const familyRole = z.enum(['OWNER', 'ADMIN', 'MEMBER', 'VIEWER']);

export const familyParamsSchema = z.object({
  familyId: z.string().uuid(),
});

export const membershipParamsSchema = familyParamsSchema.extend({
  membershipId: z.string().uuid(),
});

export const createFamilySchema = z.object({
  familyName: z.string().trim().min(1).max(200),
  inactivityThresholdDays: z.number().int().positive().optional(),
});

export const updateFamilySchema = z
  .object({
    familyName: z.string().trim().min(1).max(200).optional(),
    inactivityThresholdDays: z.number().int().positive().optional(),
  })
  .refine((value) => value.familyName !== undefined || value.inactivityThresholdDays !== undefined, {
    message: 'At least one field is required',
  });

export const createMembershipSchema = z.object({
  userId: z.string().uuid(),
  role: familyRole,
});

export const updateMembershipSchema = z.object({
  role: familyRole,
});
