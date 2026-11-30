import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../exception/app-error.js';

const identifier = {
  email: z.string().trim().email().max(255).nullable().optional(),
  mobile: z.string().trim().min(1).max(20).nullable().optional(),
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

export const registerSchema = z
  .object({
    ...identifier,
    fullName: z.string().trim().min(1).max(200),
    password: z.string().min(8).max(72),
  })
  .superRefine(requireEmailOrMobile);

export const loginSchema = z
  .object({
    ...identifier,
    password: z.string().min(1).max(72),
  })
  .superRefine(requireEmailOrMobile);

export const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

export const updateUserSchema = z
  .object({
    email: z.string().trim().email().max(255).nullable().optional(),
    mobile: z.string().trim().min(1).max(20).nullable().optional(),
    fullName: z.string().trim().min(1).max(200).optional(),
  })
  .refine((value) => value.email !== undefined || value.mobile !== undefined || value.fullName !== undefined, {
    message: 'At least one field is required',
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

export function validateParams(schema: z.ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.params);
    if (!parsed.success) {
      const detail = parsed.error.issues.map((issue) => issue.message).join('; ');
      next(new AppError(400, 'Bad Request', detail));
      return;
    }
    req.params = parsed.data as Request['params'];
    next();
  };
}

export function validateQuery(schema: z.ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      const detail = parsed.error.issues.map((issue) => issue.message).join('; ');
      next(new AppError(400, 'Bad Request', detail));
      return;
    }
    req.query = parsed.data as Request['query'];
    next();
  };
}
