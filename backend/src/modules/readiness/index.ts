import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { familyService } from '../families/index.js';
import { ReadinessController } from './readiness.controller.js';
import { readinessRepository } from './readiness.repository.js';
import { ReadinessService } from './readiness.service.js';
import {
  createFindingSchema,
  familyParamsSchema,
  findingListQuerySchema,
  findingParamsSchema,
  onboardingSchema,
  updateFindingSchema,
} from './readiness.validation.js';

export const readinessService = new ReadinessService(readinessRepository, familyService);
const controller = new ReadinessController(readinessService);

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
readinessRouter.post('/:familyId/readiness/findings/:findingId/restore', validateParams(findingParamsSchema), controller.restoreFinding);
readinessRouter.post('/:familyId/readiness/findings/:findingId/purge', validateParams(findingParamsSchema), controller.purgeFinding);
readinessRouter.get('/:familyId/onboarding', validateParams(familyParamsSchema), controller.getOnboarding);
readinessRouter.put('/:familyId/onboarding', validateParams(familyParamsSchema), validateBody(onboardingSchema), controller.saveOnboarding);
