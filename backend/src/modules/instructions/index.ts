import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { familyService } from '../families/index.js';
import { memberRepository } from '../family-members/member.repository.js';
import { InstructionController } from './instructions.controller.js';
import { instructionRepository } from './instructions.repository.js';
import { InstructionService } from './instructions.service.js';
import {
  confidentialListQuerySchema,
  createConfidentialSchema,
  createInstructionSchema,
  familyParamsSchema,
  instructionListQuerySchema,
  instructionParamsSchema,
  updateConfidentialSchema,
  updateInstructionSchema,
} from './instructions.validation.js';

export const instructionService = new InstructionService(instructionRepository, familyService, memberRepository);
const controller = new InstructionController(instructionService);

export const instructionsRouter = Router();
instructionsRouter.use(authenticate);
instructionsRouter.get('/:familyId/instructions', validateParams(familyParamsSchema), validateQuery(instructionListQuerySchema), controller.list);
instructionsRouter.post('/:familyId/instructions', validateParams(familyParamsSchema), validateBody(createInstructionSchema), controller.create);
instructionsRouter.get('/:familyId/instructions/:instructionId', validateParams(instructionParamsSchema), controller.get);
instructionsRouter.patch('/:familyId/instructions/:instructionId', validateParams(instructionParamsSchema), validateBody(updateInstructionSchema), controller.update);
instructionsRouter.delete('/:familyId/instructions/:instructionId', validateParams(instructionParamsSchema), controller.remove);
instructionsRouter.post('/:familyId/instructions/:instructionId/restore', validateParams(instructionParamsSchema), controller.restore);
instructionsRouter.get('/:familyId/confidential-instructions', validateParams(familyParamsSchema), validateQuery(confidentialListQuerySchema), controller.listConfidential);
instructionsRouter.post('/:familyId/confidential-instructions', validateParams(familyParamsSchema), validateBody(createConfidentialSchema), controller.createConfidential);
instructionsRouter.get('/:familyId/confidential-instructions/:instructionId/audit', validateParams(instructionParamsSchema), controller.audit);
instructionsRouter.post('/:familyId/confidential-instructions/:instructionId/release', validateParams(instructionParamsSchema), controller.release);
instructionsRouter.get('/:familyId/confidential-instructions/:instructionId', validateParams(instructionParamsSchema), controller.getConfidential);
instructionsRouter.patch('/:familyId/confidential-instructions/:instructionId', validateParams(instructionParamsSchema), validateBody(updateConfidentialSchema), controller.updateConfidential);
instructionsRouter.delete('/:familyId/confidential-instructions/:instructionId', validateParams(instructionParamsSchema), controller.removeConfidential);
instructionsRouter.post('/:familyId/confidential-instructions/:instructionId/restore', validateParams(instructionParamsSchema), controller.restoreConfidential);
