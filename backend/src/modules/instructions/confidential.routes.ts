import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { requireUserId } from '../../utils/http.js';
import { familyService } from '../families/index.js';
import { InstructionController } from './instructions.controller.js';
import { instructionService } from './index.js';
import { confidentialListQuerySchema, createConfidentialSchema, updateConfidentialSchema } from './instructions.validation.js';

const controller = new InstructionController(instructionService);
const instructionIdSchema = z.object({ instructionId: z.string().uuid() });

export const currentConfidentialRouter = Router();

currentConfidentialRouter.use(authenticate);
currentConfidentialRouter.get('/', validateQuery(confidentialListQuerySchema), bindFamily(controller.listConfidential));
currentConfidentialRouter.post('/', validateBody(createConfidentialSchema), bindFamily(controller.createConfidential));
currentConfidentialRouter.get('/:instructionId/audit', validateParams(instructionIdSchema), bindFamily(controller.audit));
currentConfidentialRouter.post('/:instructionId/release', validateParams(instructionIdSchema), bindFamily(controller.release));
currentConfidentialRouter.get('/:instructionId', validateParams(instructionIdSchema), bindFamily(controller.getConfidential));
currentConfidentialRouter.patch('/:instructionId', validateParams(instructionIdSchema), validateBody(updateConfidentialSchema), bindFamily(controller.updateConfidential));
currentConfidentialRouter.delete('/:instructionId', validateParams(instructionIdSchema), bindFamily(controller.removeConfidential));
currentConfidentialRouter.post('/:instructionId/restore', validateParams(instructionIdSchema), bindFamily(controller.restoreConfidential));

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
