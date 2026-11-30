import type { NextFunction, Request, Response } from 'express';
import { AppError } from './app-error.js';

export function requireUserId(req: Request): string {
  if (!req.userId) {
    throw new AppError(401, 'Unauthorized', 'Invalid token');
  }
  return req.userId;
}

export function param(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== 'string') {
    throw new AppError(400, 'Bad Request', `${name} is required`);
  }
  return value;
}

export function iso(value: Date | null | undefined): string | null {
  return value ? value.toISOString() : null;
}

export function dateOnly(value: Date | null | undefined): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

export function decimal(value: { toString(): string } | number | null | undefined): number | null {
  if (value == null) {
    return null;
  }
  return typeof value === 'number' ? value : Number(value.toString());
}

export function parseDate(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  return new Date(`${value}T00:00:00.000Z`);
}

export function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function queryFlag(value: unknown): boolean {
  return value === 'true';
}

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

export function handle(action: Handler): Handler {
  return async (req, res, next) => {
    try {
      await action(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}
