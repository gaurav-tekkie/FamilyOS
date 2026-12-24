import type { NextFunction, Request, Response } from 'express';
import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { rateLimit } from '../../middleware/rate-limit.js';
import { validateBody } from '../../middleware/validate.js';
import { requireUserId } from '../../utils/http.js';
import { familyService } from '../families/index.js';
import { AiController } from './ai.controller.js';
import { aiService } from './index.js';
import { askSchema } from './ai.validation.js';

const controller = new AiController(aiService);

export const currentAiRouter = Router();

currentAiRouter.use(authenticate);
currentAiRouter.post('/ask', rateLimit('ask-ai', 20, 15 * 60 * 1000), validateBody(askSchema), bindFamily(controller.ask));
currentAiRouter.get('/emergency', bindFamily(controller.emergency));

function bindFamily(action: (req: Request, res: Response, next: NextFunction) => Promise<void>) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const family = await familyService.currentFamily(requireUserId(req));
      req.params.familyId = family.id;
      await action(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}
