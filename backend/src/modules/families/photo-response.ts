import { createReadStream } from 'node:fs';
import type { NextFunction, Response } from 'express';
import { AppError } from '../../utils/app-error.js';
import type { StoredPhoto } from './photo.storage.js';

export function sendStoredPhoto(res: Response, photo: StoredPhoto, next: NextFunction): void {
  res.setHeader('Content-Type', photo.mimeType);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (photo.bytes) {
    res.status(200).send(photo.bytes);
    return;
  }
  if (!photo.path) {
    next(new AppError(404, 'Not Found', 'Photo not found'));
    return;
  }
  const stream = createReadStream(photo.path);
  stream.on('error', next);
  stream.pipe(res);
}
