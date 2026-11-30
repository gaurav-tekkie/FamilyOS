import { Router } from 'express';
import { EmergencyContactController } from '../controller/emergency-contacts.controller.js';
import { emergencyContactRepository } from '../repository/emergency-contacts.repository.js';
import { familyRepository } from '../repository/families.repository.js';
import { memberRepository } from '../repository/members.repository.js';
import { userRepository } from '../repository/user.repository.js';
import { authenticate } from '../security/authenticate.js';
import { EmergencyContactService } from '../service/emergency-contacts.service.js';
import { FamilyService } from '../service/families.service.js';
import { validateBody, validateParams, validateQuery } from '../validation/auth.validation.js';
import {
  contactListQuerySchema,
  contactParamsSchema,
  createContactSchema,
  familyContactParamsSchema,
  updateContactSchema,
} from '../validation/emergency-contacts.validation.js';

const contacts = new EmergencyContactService(
  emergencyContactRepository,
  new FamilyService(familyRepository, userRepository),
  memberRepository,
);
const controller = new EmergencyContactController(contacts);

export const emergencyContactsRouter = Router();
emergencyContactsRouter.use(authenticate);
emergencyContactsRouter.get(
  '/:familyId/emergency-contacts',
  validateParams(familyContactParamsSchema),
  validateQuery(contactListQuerySchema),
  controller.list,
);
emergencyContactsRouter.post(
  '/:familyId/emergency-contacts',
  validateParams(familyContactParamsSchema),
  validateBody(createContactSchema),
  controller.create,
);
emergencyContactsRouter.patch(
  '/:familyId/emergency-contacts/:contactId',
  validateParams(contactParamsSchema),
  validateBody(updateContactSchema),
  controller.update,
);
emergencyContactsRouter.delete(
  '/:familyId/emergency-contacts/:contactId',
  validateParams(contactParamsSchema),
  controller.remove,
);
