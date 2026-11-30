import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { userRepository } from '../auth/user.repository.js';
import { FamilyController } from './family.controller.js';
import { familyRepository } from './family.repository.js';
import { FamilyService } from './family.service.js';
import {
  createFamilySchema,
  createMembershipSchema,
  familyParamsSchema,
  membershipParamsSchema,
  updateFamilySchema,
  updateMembershipSchema,
} from './families.validation.js';

export { familyRepository };
export const familyService = new FamilyService(familyRepository, userRepository);
const familyController = new FamilyController(familyService);

export const familiesRouter = Router();

familiesRouter.use(authenticate);
familiesRouter.get('/', familyController.list);
familiesRouter.post('/', validateBody(createFamilySchema), familyController.create);
familiesRouter.post('/:familyId/check-in', validateParams(familyParamsSchema), familyController.checkIn);
familiesRouter.get('/:familyId', validateParams(familyParamsSchema), familyController.get);
familiesRouter.patch('/:familyId', validateParams(familyParamsSchema), validateBody(updateFamilySchema), familyController.update);
familiesRouter.get('/:familyId/memberships', validateParams(familyParamsSchema), familyController.listMemberships);
familiesRouter.post(
  '/:familyId/memberships',
  validateParams(familyParamsSchema),
  validateBody(createMembershipSchema),
  familyController.addMembership,
);
familiesRouter.patch(
  '/:familyId/memberships/:membershipId',
  validateParams(membershipParamsSchema),
  validateBody(updateMembershipSchema),
  familyController.updateMembership,
);
familiesRouter.delete(
  '/:familyId/memberships/:membershipId',
  validateParams(membershipParamsSchema),
  familyController.removeMembership,
);
