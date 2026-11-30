import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { familyService } from '../families/index.js';
import { LegacyController } from './legacy.controller.js';
import { legacyRepository } from './legacy.repository.js';
import { LegacyService } from './legacy.service.js';
import { familyParamsSchema, legacyRuleSchema } from './legacy.validation.js';

export const legacyService = new LegacyService(legacyRepository, familyService);
const controller = new LegacyController(legacyService);

export const legacyRouter = Router();
legacyRouter.use(authenticate);
legacyRouter.get('/:familyId/legacy/release-rule', validateParams(familyParamsSchema), controller.get);
legacyRouter.put('/:familyId/legacy/release-rule', validateParams(familyParamsSchema), validateBody(legacyRuleSchema), controller.save);
