import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/app-error.js';

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function rateLimit(name: string, max: number, windowMs: number) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (process.env.FAMILYOS_TEST_DB === '1' && process.env.RATE_LIMIT_TEST !== '1') {
      next();
      return;
    }
    const now = Date.now();
    const key = `${name}:${clientKey(req)}`;
    const current = buckets.get(key);
    if (!current || current.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    current.count += 1;
    if (current.count > max) {
      next(new AppError(429, 'Too Many Requests', 'Too many attempts. Try again later.'));
      return;
    }
    next();
  };
}

export function resetRateLimits(): void {
  buckets.clear();
}

function clientKey(req: Request): string {
  if (process.env.TRUST_PROXY === 'true') {
    const forwarded = req.header('x-forwarded-for')?.split(',')[0]?.trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress || req.ip || 'unknown';
}
