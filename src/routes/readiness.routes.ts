import { Router } from 'express';
import { ReadinessController } from '../controller/readiness.controller.js';
import { familyRepository } from '../repository/families.repository.js';
import { readinessRepository } from '../repository/readiness.repository.js';
import { userRepository } from '../repository/user.repository.js';
import { authenticate } from '../security/authenticate.js';
import { FamilyService } from '../service/families.service.js';
import { ReadinessService } from '../service/readiness.service.js';
import { validateBody, validateParams, validateQuery } from '../validation/auth.validation.js';
import {
  createFindingSchema,
  familyParamsSchema,
  findingListQuerySchema,
  findingParamsSchema,
  onboardingSchema,
  updateFindingSchema,
} from '../validation/readiness.validation.js';

const readiness = new ReadinessService(readinessRepository, new FamilyService(familyRepository, userRepository));
const controller = new ReadinessController(readiness);

export const readinessRouter = Router();
readinessRouter.use(authenticate);
readinessRouter.get('/:familyId/readiness', validateParams(familyParamsSchema), controller.get);
readinessRouter.post('/:familyId/readiness/calculate', validateParams(familyParamsSchema), controller.calculate);
readinessRouter.get('/:familyId/readiness/history', validateParams(familyParamsSchema), controller.history);
readinessRouter.get('/:familyId/readiness/findings', validateParams(familyParamsSchema), validateQuery(findingListQuerySchema), controller.listFindings);
readinessRouter.post('/:familyId/readiness/findings', validateParams(familyParamsSchema), validateBody(createFindingSchema), controller.createFinding);
readinessRouter.post('/:familyId/readiness/findings/:findingId/resolve', validateParams(findingParamsSchema), controller.resolveFinding);
readinessRouter.patch('/:familyId/readiness/findings/:findingId', validateParams(findingParamsSchema), validateBody(updateFindingSchema), controller.updateFinding);
readinessRouter.delete('/:familyId/readiness/findings/:findingId', validateParams(findingParamsSchema), controller.removeFinding);
readinessRouter.get('/:familyId/onboarding', validateParams(familyParamsSchema), controller.getOnboarding);
readinessRouter.put('/:familyId/onboarding', validateParams(familyParamsSchema), validateBody(onboardingSchema), controller.saveOnboarding);
