import { Router } from 'express';
import { InstructionController } from '../controller/instructions.controller.js';
import { familyRepository } from '../repository/families.repository.js';
import { instructionRepository } from '../repository/instructions.repository.js';
import { memberRepository } from '../repository/members.repository.js';
import { userRepository } from '../repository/user.repository.js';
import { authenticate } from '../security/authenticate.js';
import { FamilyService } from '../service/families.service.js';
import { InstructionService } from '../service/instructions.service.js';
import { validateBody, validateParams, validateQuery } from '../validation/auth.validation.js';
import {
  confidentialListQuerySchema,
  createConfidentialSchema,
  createInstructionSchema,
  familyParamsSchema,
  instructionListQuerySchema,
  instructionParamsSchema,
  updateConfidentialSchema,
  updateInstructionSchema,
} from '../validation/instructions.validation.js';

const instructions = new InstructionService(
  instructionRepository,
  new FamilyService(familyRepository, userRepository),
  memberRepository,
);
const controller = new InstructionController(instructions);

export const instructionsRouter = Router();
instructionsRouter.use(authenticate);
instructionsRouter.get('/:familyId/instructions', validateParams(familyParamsSchema), validateQuery(instructionListQuerySchema), controller.list);
instructionsRouter.post('/:familyId/instructions', validateParams(familyParamsSchema), validateBody(createInstructionSchema), controller.create);
instructionsRouter.get('/:familyId/instructions/:instructionId', validateParams(instructionParamsSchema), controller.get);
instructionsRouter.patch('/:familyId/instructions/:instructionId', validateParams(instructionParamsSchema), validateBody(updateInstructionSchema), controller.update);
instructionsRouter.delete('/:familyId/instructions/:instructionId', validateParams(instructionParamsSchema), controller.remove);
instructionsRouter.get('/:familyId/confidential-instructions', validateParams(familyParamsSchema), validateQuery(confidentialListQuerySchema), controller.listConfidential);
instructionsRouter.post('/:familyId/confidential-instructions', validateParams(familyParamsSchema), validateBody(createConfidentialSchema), controller.createConfidential);
instructionsRouter.get('/:familyId/confidential-instructions/:instructionId/audit', validateParams(instructionParamsSchema), controller.audit);
instructionsRouter.post('/:familyId/confidential-instructions/:instructionId/release', validateParams(instructionParamsSchema), controller.release);
instructionsRouter.get('/:familyId/confidential-instructions/:instructionId', validateParams(instructionParamsSchema), controller.getConfidential);
instructionsRouter.patch('/:familyId/confidential-instructions/:instructionId', validateParams(instructionParamsSchema), validateBody(updateConfidentialSchema), controller.updateConfidential);
instructionsRouter.delete('/:familyId/confidential-instructions/:instructionId', validateParams(instructionParamsSchema), controller.removeConfidential);
