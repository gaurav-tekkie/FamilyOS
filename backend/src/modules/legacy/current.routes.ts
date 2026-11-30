import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { requireUserId } from '../../utils/http.js';
import { familyService } from '../families/index.js';
import { LegacyController } from './legacy.controller.js';
import { legacyService } from './index.js';
import { legacyRuleSchema, updateLegacyRuleSchema } from './legacy.validation.js';

const controller = new LegacyController(legacyService);
const ruleIdSchema = z.object({ ruleId: z.string().uuid() });

export const currentLegacyRouter = Router();

currentLegacyRouter.use(authenticate);
currentLegacyRouter.get('/', bindFamily(controller.list));
currentLegacyRouter.post('/', validateBody(legacyRuleSchema), bindFamily(controller.create));
currentLegacyRouter.patch('/:ruleId', validateParams(ruleIdSchema), validateBody(updateLegacyRuleSchema), bindFamily(controller.update));
currentLegacyRouter.delete('/:ruleId', validateParams(ruleIdSchema), bindFamily(controller.remove));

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
