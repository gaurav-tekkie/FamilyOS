import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { familyService } from '../families/index.js';
import { memberRepository } from '../family-members/member.repository.js';
import { AssetController } from './assets.controller.js';
import { assetRepository } from './assets.repository.js';
import { AssetService } from './assets.service.js';
import {
  assetListQuerySchema,
  assetParamsSchema,
  createAssetSchema,
  familyAssetParamsSchema,
  nomineeParamsSchema,
  nomineeSchema,
  updateAssetSchema,
} from './assets.validation.js';

export const assetService = new AssetService(assetRepository, familyService, memberRepository);
const controller = new AssetController(assetService);

export const assetsRouter = Router();
assetsRouter.use(authenticate);
assetsRouter.get('/:familyId/assets', validateParams(familyAssetParamsSchema), validateQuery(assetListQuerySchema), controller.list);
assetsRouter.post('/:familyId/assets', validateParams(familyAssetParamsSchema), validateBody(createAssetSchema), controller.create);
assetsRouter.get('/:familyId/assets/:assetId', validateParams(assetParamsSchema), controller.get);
assetsRouter.patch('/:familyId/assets/:assetId', validateParams(assetParamsSchema), validateBody(updateAssetSchema), controller.update);
assetsRouter.delete('/:familyId/assets/:assetId', validateParams(assetParamsSchema), controller.remove);
assetsRouter.post('/:familyId/assets/:assetId/restore', validateParams(assetParamsSchema), controller.restore);
assetsRouter.get('/:familyId/assets/:assetId/nominees', validateParams(assetParamsSchema), controller.listNominees);
assetsRouter.post('/:familyId/assets/:assetId/nominees', validateParams(assetParamsSchema), validateBody(nomineeSchema), controller.addNominee);
assetsRouter.patch('/:familyId/assets/:assetId/nominees/:nomineeId', validateParams(nomineeParamsSchema), validateBody(nomineeSchema), controller.updateNominee);
assetsRouter.delete('/:familyId/assets/:assetId/nominees/:nomineeId', validateParams(nomineeParamsSchema), controller.removeNominee);
