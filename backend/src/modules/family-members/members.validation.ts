import { z } from 'zod';
import { optionalMobile } from '../../utils/mobile-field.js';
import { relationshipTypes } from './members.types.js';

const relationship = z.enum(relationshipTypes);
const uuid = z.string().uuid();
const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

const memberFields = {
  userId: uuid.nullable().optional(),
  fullName: z.string().trim().min(1).max(200),
  nickname: z.string().trim().min(1).max(100).nullable().optional(),
  mobile: optionalMobile,
  email: z.string().trim().email().max(255).nullable().optional(),
  relationship,
  dateOfBirth: dateOnly.nullable().optional(),
  photoUrl: z.string().trim().min(1).nullable().optional(),
  isPrimaryFinancialManager: z.boolean().optional(),
  isExecutor: z.boolean().optional(),
  isGuardian: z.boolean().optional(),
  isEmergencyContact: z.boolean().optional(),
  emergencyOptOut: z.boolean().optional(),
  accessLevel: z.number().int().min(0).max(4).optional(),
};

export const familyMemberParamsSchema = z.object({
  familyId: uuid,
});

export const memberParamsSchema = familyMemberParamsSchema.extend({
  memberId: uuid,
});

export const listMembersQuerySchema = z.object({
  includeDeleted: z
    .enum(['true', 'false'])
    .optional()
    .transform((value) => value === 'true'),
});

export const createMemberSchema = z.object({
  ...memberFields,
  fullName: memberFields.fullName,
  relationship,
});

export const updateMemberSchema = z
  .object({
    ...memberFields,
    fullName: memberFields.fullName.optional(),
    relationship: relationship.optional(),
    isVerified: z.boolean().optional(),
    profileCompletionPct: z.number().min(0).max(100).optional(),
    lastReviewedAt: z.string().datetime().nullable().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'At least one field is required',
  });
