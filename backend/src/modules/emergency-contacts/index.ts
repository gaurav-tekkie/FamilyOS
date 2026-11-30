import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { familyService } from '../families/index.js';
import { memberRepository } from '../family-members/member.repository.js';
import { EmergencyContactController } from './emergency-contacts.controller.js';
import { emergencyContactRepository } from './emergency-contacts.repository.js';
import { EmergencyContactService } from './emergency-contacts.service.js';
import {
  contactListQuerySchema,
  contactParamsSchema,
  createContactSchema,
  familyContactParamsSchema,
  updateContactSchema,
} from './emergency-contacts.validation.js';

export const emergencyContactService = new EmergencyContactService(emergencyContactRepository, familyService, memberRepository);
const controller = new EmergencyContactController(emergencyContactService);

export const emergencyContactsRouter = Router();
emergencyContactsRouter.use(authenticate);
emergencyContactsRouter.get('/:familyId/emergency-contacts', validateParams(familyContactParamsSchema), validateQuery(contactListQuerySchema), controller.list);
emergencyContactsRouter.post('/:familyId/emergency-contacts', validateParams(familyContactParamsSchema), validateBody(createContactSchema), controller.create);
emergencyContactsRouter.patch('/:familyId/emergency-contacts/:contactId', validateParams(contactParamsSchema), validateBody(updateContactSchema), controller.update);
emergencyContactsRouter.delete('/:familyId/emergency-contacts/:contactId', validateParams(contactParamsSchema), controller.remove);
emergencyContactsRouter.post('/:familyId/emergency-contacts/:contactId/restore', validateParams(contactParamsSchema), controller.restore);
