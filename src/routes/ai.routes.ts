import { Router } from 'express';
import { AiController } from '../controller/ai.controller.js';
import { aiRepository } from '../repository/ai.repository.js';
import { familyRepository } from '../repository/families.repository.js';
import { userRepository } from '../repository/user.repository.js';
import { authenticate } from '../security/authenticate.js';
import { AiService } from '../service/ai.service.js';
import { FamilyService } from '../service/families.service.js';
import { validateBody, validateParams } from '../validation/auth.validation.js';
import { askSchema, familyParamsSchema } from '../validation/ai.validation.js';

const ai = new AiService(aiRepository, new FamilyService(familyRepository, userRepository));
const controller = new AiController(ai);

export const aiRouter = Router();
aiRouter.use(authenticate);
aiRouter.post('/:familyId/ai/ask', validateParams(familyParamsSchema), validateBody(askSchema), controller.ask);
