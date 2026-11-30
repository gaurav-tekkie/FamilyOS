import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { requireUserId } from '../../utils/http.js';
import { familyService } from '../families/index.js';
import { EmergencyContactController } from './emergency-contacts.controller.js';
import { emergencyContactService } from './index.js';
import { contactListQuerySchema, createContactSchema, updateContactSchema } from './emergency-contacts.validation.js';

const controller = new EmergencyContactController(emergencyContactService);
const contactIdSchema = z.object({ contactId: z.string().uuid() });

export const currentEmergencyContactsRouter = Router();

currentEmergencyContactsRouter.use(authenticate);
currentEmergencyContactsRouter.get('/', validateQuery(contactListQuerySchema), bindFamily(controller.list));
currentEmergencyContactsRouter.post('/', validateBody(createContactSchema), bindFamily(controller.create));
currentEmergencyContactsRouter.patch('/:contactId', validateParams(contactIdSchema), validateBody(updateContactSchema), bindFamily(controller.update));
currentEmergencyContactsRouter.post('/:contactId/purge', validateParams(contactIdSchema), bindFamily(controller.purge));
currentEmergencyContactsRouter.delete('/:contactId', validateParams(contactIdSchema), bindFamily(controller.remove));
currentEmergencyContactsRouter.post('/:contactId/restore', validateParams(contactIdSchema), bindFamily(controller.restore));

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
