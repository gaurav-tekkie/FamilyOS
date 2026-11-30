import { z } from 'zod';
import { accessScopes, confidentialityLevels, instructionCategories, releaseTriggers } from '../dto/instructions.dto.js';

const uuid = z.string().uuid();
const flag = z.enum(['true', 'false']).optional();

export const instructionListQuerySchema = z.object({
  includeDeleted: flag,
  category: z.enum(instructionCategories).optional(),
});
export const confidentialListQuerySchema = z.object({ includeDeleted: flag });
export const familyParamsSchema = z.object({ familyId: uuid });
export const instructionParamsSchema = familyParamsSchema.extend({ instructionId: uuid });

export const createInstructionSchema = z.object({
  category: z.enum(instructionCategories),
  title: z.string().trim().min(1).max(255),
  instructionText: z.string().trim().min(1),
  priorityOrder: z.number().int().positive().optional(),
  isActive: z.boolean().optional(),
});

export const updateInstructionSchema = z
  .object({
    category: z.enum(instructionCategories).optional(),
    title: z.string().trim().min(1).max(255).optional(),
    instructionText: z.string().trim().min(1).optional(),
    priorityOrder: z.number().int().positive().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'At least one field is required',
  });

const confidentialFields = {
  instructionTitle: z.string().trim().min(1).max(200),
  instructionCategory: z.enum(instructionCategories),
  instructionText: z.string().trim().min(1),
  confidentialityLevel: z.enum(confidentialityLevels).optional(),
  releaseTrigger: z.enum(releaseTriggers),
  releaseAfterDays: z.number().int().min(0).nullable().optional(),
  accessScope: z.enum(accessScopes).optional(),
  recipientMemberId: uuid.nullable().optional(),
};

export const createConfidentialSchema = z.object(confidentialFields);

export const updateConfidentialSchema = z
  .object({
    ...confidentialFields,
    instructionTitle: confidentialFields.instructionTitle.optional(),
    instructionCategory: confidentialFields.instructionCategory.optional(),
    instructionText: confidentialFields.instructionText.optional(),
    releaseTrigger: confidentialFields.releaseTrigger.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: 'At least one field is required',
  });
