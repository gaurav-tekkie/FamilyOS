import { Router } from 'express';
import { AssetController } from '../controller/assets.controller.js';
import { assetRepository } from '../repository/assets.repository.js';
import { familyRepository } from '../repository/families.repository.js';
import { memberRepository } from '../repository/members.repository.js';
import { userRepository } from '../repository/user.repository.js';
import { authenticate } from '../security/authenticate.js';
import { AssetService } from '../service/assets.service.js';
import { FamilyService } from '../service/families.service.js';
import { validateBody, validateParams, validateQuery } from '../validation/auth.validation.js';
import {
  assetListQuerySchema,
  assetParamsSchema,
  createAssetSchema,
  familyAssetParamsSchema,
  nomineeParamsSchema,
  nomineeSchema,
  updateAssetSchema,
} from '../validation/assets.validation.js';

const assets = new AssetService(
  assetRepository,
  new FamilyService(familyRepository, userRepository),
  memberRepository,
);
const controller = new AssetController(assets);

export const assetsRouter = Router();
assetsRouter.use(authenticate);
assetsRouter.get('/:familyId/assets', validateParams(familyAssetParamsSchema), validateQuery(assetListQuerySchema), controller.list);
assetsRouter.post('/:familyId/assets', validateParams(familyAssetParamsSchema), validateBody(createAssetSchema), controller.create);
assetsRouter.get('/:familyId/assets/:assetId', validateParams(assetParamsSchema), controller.get);
assetsRouter.patch('/:familyId/assets/:assetId', validateParams(assetParamsSchema), validateBody(updateAssetSchema), controller.update);
assetsRouter.delete('/:familyId/assets/:assetId', validateParams(assetParamsSchema), controller.remove);
assetsRouter.get('/:familyId/assets/:assetId/nominees', validateParams(assetParamsSchema), controller.listNominees);
assetsRouter.post('/:familyId/assets/:assetId/nominees', validateParams(assetParamsSchema), validateBody(nomineeSchema), controller.addNominee);
assetsRouter.patch('/:familyId/assets/:assetId/nominees/:nomineeId', validateParams(nomineeParamsSchema), validateBody(nomineeSchema), controller.updateNominee);
assetsRouter.delete('/:familyId/assets/:assetId/nominees/:nomineeId', validateParams(nomineeParamsSchema), controller.removeNominee);
