import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { familyService } from '../families/index.js';
import { memberRepository } from '../family-members/member.repository.js';
import { DocumentController } from './documents.controller.js';
import { documentRepository } from './documents.repository.js';
import { DocumentService } from './documents.service.js';
import {
  createDocumentSchema,
  documentListQuerySchema,
  documentParamsSchema,
  familyDocumentParamsSchema,
  updateDocumentSchema,
} from './documents.validation.js';

export const documentService = new DocumentService(documentRepository, familyService, memberRepository);
const controller = new DocumentController(documentService);

export const documentsRouter = Router();
documentsRouter.use(authenticate);
documentsRouter.get('/:familyId/documents', validateParams(familyDocumentParamsSchema), validateQuery(documentListQuerySchema), controller.list);
documentsRouter.post('/:familyId/documents', validateParams(familyDocumentParamsSchema), validateBody(createDocumentSchema), controller.create);
documentsRouter.get('/:familyId/documents/:documentId/content', validateParams(documentParamsSchema), controller.content);
documentsRouter.get('/:familyId/documents/:documentId', validateParams(documentParamsSchema), controller.get);
documentsRouter.patch('/:familyId/documents/:documentId', validateParams(documentParamsSchema), validateBody(updateDocumentSchema), controller.update);
documentsRouter.delete('/:familyId/documents/:documentId', validateParams(documentParamsSchema), controller.remove);
documentsRouter.post('/:familyId/documents/:documentId/restore', validateParams(documentParamsSchema), controller.restore);
