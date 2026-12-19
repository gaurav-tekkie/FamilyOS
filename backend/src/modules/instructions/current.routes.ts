import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { requireUserId } from '../../utils/http.js';
import { familyService } from '../families/index.js';
import { InstructionController } from './instructions.controller.js';
import { instructionService } from './index.js';
import { createInstructionSchema, instructionListQuerySchema, updateInstructionSchema } from './instructions.validation.js';

const controller = new InstructionController(instructionService);
const instructionIdSchema = z.object({ instructionId: z.string().uuid() });

export const currentInstructionsRouter = Router();

currentInstructionsRouter.use(authenticate);
currentInstructionsRouter.get('/', validateQuery(instructionListQuerySchema), bindFamily(controller.list));
currentInstructionsRouter.post('/', validateBody(createInstructionSchema), bindFamily(controller.create));
currentInstructionsRouter.get('/:instructionId', validateParams(instructionIdSchema), bindFamily(controller.get));
currentInstructionsRouter.patch('/:instructionId', validateParams(instructionIdSchema), validateBody(updateInstructionSchema), bindFamily(controller.update));
currentInstructionsRouter.delete('/:instructionId', validateParams(instructionIdSchema), bindFamily(controller.remove));
currentInstructionsRouter.post('/:instructionId/restore', validateParams(instructionIdSchema), bindFamily(controller.restore));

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
