import type { NextFunction, Request, Response } from 'express';
import { logger } from '../config/logger.js';
import { AppError } from './app-error.js';

export function errorHandler(error: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (error instanceof AppError) {
    res.status(error.status).json({
      status: error.status,
      title: error.title,
      detail: error.message,
    });
    return;
  }

  logger.error({ err: error }, 'Unhandled error');
  res.status(500).json({
    status: 500,
    title: 'Internal Server Error',
    detail: 'An unexpected error occurred. Please try again later.',
  });
}
