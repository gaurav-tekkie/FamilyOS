import { z } from 'zod';

const uuid = z.string().uuid();
const contactFields = {
  familyMemberId: uuid.nullable().optional(),
  contactName: z.string().trim().min(1).max(200).nullable().optional(),
  phone: z.string().trim().min(1).max(24).nullable().optional(),
  email: z.string().trim().email().max(255).nullable().optional(),
  contactType: z.enum(['PRIMARY', 'SECONDARY', 'DOCTOR', 'HOSPITAL', 'OTHER']).nullable().optional(),
  address: z.string().trim().max(255).nullable().optional(),
  priorityOrder: z.number().int().positive().nullable().optional(),
  isExternal: z.boolean().optional(),
};

export const contactListQuerySchema = z.object({
  includeDeleted: z.enum(['true', 'false']).optional(),
});
export const familyContactParamsSchema = z.object({ familyId: uuid });
export const contactParamsSchema = familyContactParamsSchema.extend({ contactId: uuid });

export const createContactSchema = z.object(contactFields).refine(
  (value) => value.familyMemberId || value.contactName || value.phone || value.email,
  { message: 'A name, phone, email, or family member is required' },
);

export const updateContactSchema = z.object(contactFields).refine(
  (value) => Object.values(value).some((item) => item !== undefined),
  { message: 'At least one field is required' },
);
