import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { requireUserId } from '../../utils/http.js';
import { familyService } from '../families/index.js';
import { ReadinessController } from './readiness.controller.js';
import { readinessService } from './index.js';
import { createFindingSchema, findingListQuerySchema, onboardingSchema, updateFindingSchema } from './readiness.validation.js';

const controller = new ReadinessController(readinessService);
const findingIdSchema = z.object({ findingId: z.string().uuid() });

export const currentReadinessRouter = Router();

currentReadinessRouter.use(authenticate);
currentReadinessRouter.get('/', bindFamily(controller.get));
currentReadinessRouter.post('/calculate', bindFamily(controller.calculate));
currentReadinessRouter.get('/findings', validateQuery(findingListQuerySchema), bindFamily(controller.listFindings));
currentReadinessRouter.post('/findings', validateBody(createFindingSchema), bindFamily(controller.createFinding));
currentReadinessRouter.post('/findings/:findingId/resolve', validateParams(findingIdSchema), bindFamily(controller.resolveFinding));
currentReadinessRouter.patch('/findings/:findingId', validateParams(findingIdSchema), validateBody(updateFindingSchema), bindFamily(controller.updateFinding));
currentReadinessRouter.delete('/findings/:findingId', validateParams(findingIdSchema), bindFamily(controller.removeFinding));
currentReadinessRouter.post('/findings/:findingId/restore', validateParams(findingIdSchema), bindFamily(controller.restoreFinding));
currentReadinessRouter.post('/findings/:findingId/purge', validateParams(findingIdSchema), bindFamily(controller.purgeFinding));
currentReadinessRouter.get('/history', bindFamily(controller.history));
currentReadinessRouter.get('/onboarding', bindFamily(controller.getOnboarding));
currentReadinessRouter.put('/onboarding', validateBody(onboardingSchema), bindFamily(controller.saveOnboarding));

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
