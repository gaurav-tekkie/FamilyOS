import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';

export function requireHttps(req: Request, res: Response, next: NextFunction): void {
  if (!env.production || req.path === '/health') {
    next();
    return;
  }
  const forwarded = req.header('x-forwarded-proto')?.split(',')[0]?.trim();
  if (req.secure || forwarded === 'https') {
    next();
    return;
  }
  res.status(400).json({
    status: 400,
    title: 'Bad Request',
    detail: 'HTTPS is required',
  });
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cache-Control', 'no-store');
  if (env.production) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
}
