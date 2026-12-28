import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../utils/app-error.js';
import { optionalMobile } from '../../utils/mobile-field.js';
import { MOBILE_MESSAGE, nationalMobile } from '../../utils/phone.js';

const optionalEmail = z.string().trim().email().max(255).nullable().optional();

const requiredEmail = z.string().trim().email().max(255).transform((value) => value.toLowerCase());

const requiredMobile = z
  .string()
  .trim()
  .min(1)
  .max(24)
  .superRefine((value, ctx) => {
    if (!nationalMobile(value)) {
      ctx.addIssue({ code: 'custom', message: MOBILE_MESSAGE });
    }
  })
  .transform((value) => nationalMobile(value) as string);

const identifier = {
  email: optionalEmail,
  mobile: optionalMobile,
};

function requireEmailOrMobile(value: { email?: string | null; mobile?: string | null }, ctx: z.RefinementCtx): void {
  const email = value.email?.trim();
  const mobile = value.mobile?.trim();
  if (!email && !mobile) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Email or mobile is required',
      path: ['email'],
    });
  }
}

export const registerSchema = z.object({
  email: requiredEmail,
  mobile: requiredMobile,
  fullName: z.string().trim().min(1).max(200),
  password: z.string().min(8).max(72),
  otp: z.string().trim().regex(/^\d{6}$/).optional(),
});

export const registerOtpSchema = z.object({
  email: requiredEmail,
  mobile: requiredMobile,
  fullName: z.string().trim().min(1).max(200),
  password: z.string().min(8).max(72),
});

export const deviceLoginSchema = z.object({
  deviceToken: z.string().min(1),
});

export const deviceLoginEnableSchema = z.preprocess(
  (value) => value ?? {},
  z.object({
    previousDeviceToken: z.string().min(1).max(200).optional(),
    enrollmentSecret: z.string().min(1).max(200).optional(),
  }),
);

export const deviceLoginDisableSchema = z.preprocess(
  (value) => value ?? {},
  z.object({
    deviceToken: z.string().min(1).max(200).optional(),
    enrollmentSecret: z.string().min(1).max(200).optional(),
    allDevices: z.boolean().optional(),
  }),
);

export const loginSchema = z
  .object({
    ...identifier,
    password: z.string().min(1).max(72),
  })
  .superRefine(requireEmailOrMobile);

export const refreshSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

export const forgotPasswordSchema = z.object(identifier).superRefine(requireEmailOrMobile);

export const resetPasswordSchema = z
  .object({
    ...identifier,
    code: z.string().trim().regex(/^\d{6}$/),
    password: z.string().min(8).max(72),
  })
  .superRefine(requireEmailOrMobile);

export const updateUserSchema = z
  .object({
    email: z.string().trim().email().max(255).nullable().optional(),
    fullName: z.string().trim().min(1).max(200).optional(),
    password: z.string().min(1).max(72).optional(),
  })
  .refine((value) => value.email !== undefined || value.fullName !== undefined, {
    message: 'At least one field is required',
  });

export const emailVerifySchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/),
});

export const emailChangeSchema = z.object({
  email: requiredEmail,
  password: z.string().min(1).max(72),
});

export function validateBody(schema: z.ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const detail = parsed.error.issues.map((issue) => issue.message).join('; ');
      next(new AppError(400, 'Bad Request', detail));
      return;
    }
    req.body = parsed.data;
    next();
  };
}
