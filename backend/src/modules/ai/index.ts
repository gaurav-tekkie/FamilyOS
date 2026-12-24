import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { rateLimit } from '../../middleware/rate-limit.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { dashboard } from '../dashboard/index.js';
import { familyService } from '../families/index.js';
import { AiController } from './ai.controller.js';
import { aiRepository } from './ai.repository.js';
import { AiService } from './ai.service.js';
import { askSchema, familyParamsSchema } from './ai.validation.js';

export const aiService = new AiService(aiRepository, familyService, dashboard);
const controller = new AiController(aiService);

export const aiRouter = Router();
aiRouter.use(authenticate);
aiRouter.post('/:familyId/ai/ask', rateLimit('ask-ai', 20, 15 * 60 * 1000), validateParams(familyParamsSchema), validateBody(askSchema), controller.ask);
aiRouter.get('/:familyId/ai/emergency', validateParams(familyParamsSchema), controller.emergency);
