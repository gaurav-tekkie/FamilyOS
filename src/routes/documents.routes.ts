import { Router } from 'express';
import { DocumentController } from '../controller/documents.controller.js';
import { documentRepository } from '../repository/documents.repository.js';
import { familyRepository } from '../repository/families.repository.js';
import { memberRepository } from '../repository/members.repository.js';
import { userRepository } from '../repository/user.repository.js';
import { authenticate } from '../security/authenticate.js';
import { DocumentService } from '../service/documents.service.js';
import { FamilyService } from '../service/families.service.js';
import { validateBody, validateParams, validateQuery } from '../validation/auth.validation.js';
import {
  createDocumentSchema,
  documentListQuerySchema,
  documentParamsSchema,
  familyDocumentParamsSchema,
  updateDocumentSchema,
} from '../validation/documents.validation.js';

const documents = new DocumentService(
  documentRepository,
  new FamilyService(familyRepository, userRepository),
  memberRepository,
);
const controller = new DocumentController(documents);

export const documentsRouter = Router();
documentsRouter.use(authenticate);
documentsRouter.get('/:familyId/documents', validateParams(familyDocumentParamsSchema), validateQuery(documentListQuerySchema), controller.list);
documentsRouter.post('/:familyId/documents', validateParams(familyDocumentParamsSchema), validateBody(createDocumentSchema), controller.create);
documentsRouter.get('/:familyId/documents/:documentId/content', validateParams(documentParamsSchema), controller.content);
documentsRouter.get('/:familyId/documents/:documentId', validateParams(documentParamsSchema), controller.get);
documentsRouter.patch('/:familyId/documents/:documentId', validateParams(documentParamsSchema), validateBody(updateDocumentSchema), controller.update);
documentsRouter.delete('/:familyId/documents/:documentId', validateParams(documentParamsSchema), controller.remove);
