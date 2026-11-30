import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { requireUserId } from '../../utils/http.js';
import { familyService } from '../families/index.js';
import { AssetController } from './assets.controller.js';
import { assetService } from './index.js';
import { assetListQuerySchema, createAssetSchema, nomineeSchema, updateAssetSchema } from './assets.validation.js';

const controller = new AssetController(assetService);
const assetIdSchema = z.object({ assetId: z.string().uuid() });
const nomineeParamsSchema = assetIdSchema.extend({ nomineeId: z.string().uuid() });

export const currentAssetsRouter = Router();

currentAssetsRouter.use(authenticate);
currentAssetsRouter.get('/', validateQuery(assetListQuerySchema), bindFamily(controller.list));
currentAssetsRouter.post('/', validateBody(createAssetSchema), bindFamily(controller.create));
currentAssetsRouter.get('/:assetId/nominees', validateParams(assetIdSchema), bindFamily(controller.listNominees));
currentAssetsRouter.post('/:assetId/nominees', validateParams(assetIdSchema), validateBody(nomineeSchema), bindFamily(controller.addNominee));
currentAssetsRouter.patch('/:assetId/nominees/:nomineeId', validateParams(nomineeParamsSchema), validateBody(nomineeSchema), bindFamily(controller.updateNominee));
currentAssetsRouter.delete('/:assetId/nominees/:nomineeId', validateParams(nomineeParamsSchema), bindFamily(controller.removeNominee));
currentAssetsRouter.get('/:assetId', validateParams(assetIdSchema), bindFamily(controller.get));
currentAssetsRouter.patch('/:assetId', validateParams(assetIdSchema), validateBody(updateAssetSchema), bindFamily(controller.update));
currentAssetsRouter.post('/:assetId/purge', validateParams(assetIdSchema), bindFamily(controller.purge));
currentAssetsRouter.delete('/:assetId', validateParams(assetIdSchema), bindFamily(controller.remove));
currentAssetsRouter.post('/:assetId/restore', validateParams(assetIdSchema), bindFamily(controller.restore));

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
