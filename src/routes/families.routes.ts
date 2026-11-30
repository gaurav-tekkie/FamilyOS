import { Router } from 'express';
import { FamilyController } from '../controller/families.controller.js';
import { familyRepository } from '../repository/families.repository.js';
import { userRepository } from '../repository/user.repository.js';
import { authenticate } from '../security/authenticate.js';
import { FamilyService } from '../service/families.service.js';
import { validateBody, validateParams } from '../validation/auth.validation.js';
import {
  createMembershipSchema,
  createFamilySchema,
  familyParamsSchema,
  membershipParamsSchema,
  updateFamilySchema,
  updateMembershipSchema,
} from '../validation/families.validation.js';

const familyService = new FamilyService(familyRepository, userRepository);
const familyController = new FamilyController(familyService);

export const familyRouter = Router();

familyRouter.use(authenticate);

familyRouter.get('/', familyController.list);
familyRouter.post('/', validateBody(createFamilySchema), familyController.create);
familyRouter.post('/:familyId/check-in', validateParams(familyParamsSchema), familyController.checkIn);

familyRouter.get('/:familyId', validateParams(familyParamsSchema), familyController.get);
familyRouter.put(
  '/:familyId',
  validateParams(familyParamsSchema),
  validateBody(updateFamilySchema),
  familyController.update,
);

familyRouter.get('/:familyId/memberships', validateParams(familyParamsSchema), familyController.listMemberships);
familyRouter.post(
  '/:familyId/memberships',
  validateParams(familyParamsSchema),
  validateBody(createMembershipSchema),
  familyController.addMembership,
);
familyRouter.patch(
  '/:familyId/memberships/:membershipId',
  validateParams(membershipParamsSchema),
  validateBody(updateMembershipSchema),
  familyController.updateMembership,
);
familyRouter.delete(
  '/:familyId/memberships/:membershipId',
  validateParams(membershipParamsSchema),
  familyController.removeMembership,
);
