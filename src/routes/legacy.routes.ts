import { Router } from 'express';
import { LegacyController } from '../controller/legacy.controller.js';
import { familyRepository } from '../repository/families.repository.js';
import { legacyRepository } from '../repository/legacy.repository.js';
import { userRepository } from '../repository/user.repository.js';
import { authenticate } from '../security/authenticate.js';
import { FamilyService } from '../service/families.service.js';
import { LegacyService } from '../service/legacy.service.js';
import { validateBody, validateParams } from '../validation/auth.validation.js';
import { familyParamsSchema, legacyRuleSchema } from '../validation/legacy.validation.js';

const legacy = new LegacyService(legacyRepository, new FamilyService(familyRepository, userRepository));
const controller = new LegacyController(legacy);

export const legacyRouter = Router();
legacyRouter.use(authenticate);
legacyRouter.get('/:familyId/legacy/release-rule', validateParams(familyParamsSchema), controller.get);
legacyRouter.put('/:familyId/legacy/release-rule', validateParams(familyParamsSchema), validateBody(legacyRuleSchema), controller.save);
