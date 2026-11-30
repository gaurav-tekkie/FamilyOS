import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../utils/app-error.js';

export function validateBody(schema: z.ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      next(new AppError(400, 'Bad Request', parsed.error.issues.map((issue) => issue.message).join('; ')));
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
      next(new AppError(400, 'Bad Request', parsed.error.issues.map((issue) => issue.message).join('; ')));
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
      next(new AppError(400, 'Bad Request', parsed.error.issues.map((issue) => issue.message).join('; ')));
      return;
    }
    req.query = parsed.data as Request['query'];
    next();
  };
}
