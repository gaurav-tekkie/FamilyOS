import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/app-error.js';

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof AppError) {
    res.status(error.status).json({
      status: error.status,
      title: error.title,
      detail: error.message,
    });
    return;
  }

  console.error(error instanceof Error ? error.message : 'Unexpected error');
  res.status(500).json({
    status: 500,
    title: 'Internal Server Error',
    detail: 'An unexpected error occurred. Please try again later.',
  });
}
