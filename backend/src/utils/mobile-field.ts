import { z } from 'zod';
import { MOBILE_MESSAGE, nationalMobile } from './phone.js';

export const optionalMobile = z
  .string()
  .trim()
  .min(1)
  .max(24)
  .superRefine((value, ctx) => {
    if (!nationalMobile(value)) {
      ctx.addIssue({ code: 'custom', message: MOBILE_MESSAGE });
    }
  })
  .transform((value) => nationalMobile(value) as string)
  .nullable()
  .optional();
