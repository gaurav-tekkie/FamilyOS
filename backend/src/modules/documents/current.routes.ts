import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { rateLimit } from '../../middleware/rate-limit.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { AppError } from '../../utils/app-error.js';
import { requireUserId } from '../../utils/http.js';
import { familyService } from '../families/index.js';
import { DocumentController } from './documents.controller.js';
import { pendingStorageUrl } from './documents.service.js';
import { documentService } from './index.js';
import { createDocumentSchema, documentListQuerySchema, updateDocumentSchema } from './documents.validation.js';
import type { DocumentCreate } from './documents.types.js';

const controller = new DocumentController(documentService);
const documentIdSchema = z.object({ documentId: z.string().uuid() });
const currentCreateSchema = createDocumentSchema.extend({ storageUrl: z.string().trim().min(1).optional() });
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

export const currentDocumentsRouter = Router();

currentDocumentsRouter.use(authenticate);
currentDocumentsRouter.get('/', validateQuery(documentListQuerySchema), bindFamily(controller.list));
currentDocumentsRouter.post('/', validateBody(currentCreateSchema), async (req, res, next) => {
  const body = req.body as DocumentCreate;
  req.body = { ...body, storageUrl: body.storageUrl ?? pendingStorageUrl };
  await bindFamily(controller.create)(req, res, next);
});
currentDocumentsRouter.post('/:documentId/upload', rateLimit('upload', 30, 15 * 60 * 1000), validateParams(documentIdSchema), upload.single('file'), uploadGuard, bindFamily(controller.upload));
currentDocumentsRouter.get('/:documentId/download', validateParams(documentIdSchema), bindFamily(controller.download));
currentDocumentsRouter.get('/:documentId', validateParams(documentIdSchema), bindFamily(controller.get));
currentDocumentsRouter.patch('/:documentId', validateParams(documentIdSchema), validateBody(updateDocumentSchema), bindFamily(controller.update));
currentDocumentsRouter.post('/:documentId/purge', validateParams(documentIdSchema), bindFamily(controller.purge));
currentDocumentsRouter.delete('/:documentId', validateParams(documentIdSchema), bindFamily(controller.remove));
currentDocumentsRouter.post('/:documentId/restore', validateParams(documentIdSchema), bindFamily(controller.restore));

function bindFamily(action: (req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => Promise<void>) {
  return async (req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
    try {
      const family = await familyService.currentFamily(requireUserId(req));
      req.params.familyId = family.id;
      await action(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}

function uploadGuard(error: unknown, _req: import('express').Request, _res: import('express').Response, next: import('express').NextFunction) {
  if (error instanceof multer.MulterError) {
    next(new AppError(400, 'Bad Request', error.code === 'LIMIT_FILE_SIZE' ? 'File must be 15 MB or smaller' : error.message));
    return;
  }
  next(error);
}
