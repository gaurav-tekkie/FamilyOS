import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { param, requireUserId } from '../../utils/http.js';
import { familyService } from '../families/index.js';
import { LegacyController } from './legacy.controller.js';
import { legacyService } from './index.js';
import { cancelVerification, confirmOwnerCheckIn, deleteLegacyPlan, recipientCatalog, replaceRecipients, respondToRequest, verificationStatus } from './legacy-release.service.js';
import { activatePlanSetup, confirmPlanSetup, readPlanSetup, saveExclusions, savePlanHelpers, savePlanSetup } from './legacy-setup.service.js';
import { legacyRuleSchema, updateLegacyRuleSchema } from './legacy.validation.js';

const controller = new LegacyController(legacyService);
const ruleIdSchema = z.object({ ruleId: z.string().uuid() });

export const currentLegacyRouter = Router();

const passwordSchema = z.object({ password: z.string().min(1).max(200).optional() });
const requiredPasswordSchema = z.object({ password: z.string().min(1).max(200) });
const respondSchema = z.object({
  decision: z.enum(['APPROVE', 'DISPUTE']),
  password: z.string().min(1).max(200),
});
const recipientSchema = z.object({
  subjectType: z.enum(['DOCUMENT', 'ASSET', 'CONFIDENTIAL']),
  subjectId: z.string().uuid(),
  memberIds: z.array(z.string().uuid()).max(20),
  password: z.string().min(1).max(200),
});
const requestParams = z.object({ requestId: z.string().uuid() });
const selectedItemSchema = z.object({
  subjectType: z.enum(['DOCUMENT', 'ASSET', 'CONFIDENTIAL']),
  subjectId: z.string().uuid(),
});
const setupSchema = z.object({
  currentStep: z.number().int().min(1).max(9),
  selectedItems: z.array(selectedItemSchema).max(200),
});
const exclusionSchema = z.object({
  items: z.array(selectedItemSchema).max(200),
});
const helperSchema = z.object({
  memberIds: z.array(z.string().uuid()).max(20),
});

currentLegacyRouter.use(authenticate);
currentLegacyRouter.get('/verification', async (req, res, next) => {
  try {
    const family = await familyService.currentFamily(requireUserId(req));
    res.status(200).json(await verificationStatus(family.id, requireUserId(req)));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/verification/check-in', validateBody(passwordSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    await confirmOwnerCheckIn(family.id, actorId, req.body.password);
    res.status(200).json(await verificationStatus(family.id, actorId));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/verification/cancel', validateBody(passwordSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    await cancelVerification(family.id, actorId, req.body.password);
    res.status(200).json(await verificationStatus(family.id, actorId));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/verification/requests/:requestId', validateParams(requestParams), validateBody(respondSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    await respondToRequest(family.id, actorId, param(req, 'requestId'), req.body.decision, req.body.password);
    res.status(200).json(await verificationStatus(family.id, actorId));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.get('/verification/catalog', async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    res.status(200).json(await recipientCatalog(family.id, actorId));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.put('/verification/recipients', validateBody(recipientSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    await replaceRecipients(family.id, actorId, req.body.subjectType, req.body.subjectId, req.body.memberIds, req.body.password);
    res.status(200).json(await recipientCatalog(family.id, actorId));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.get('/setup', async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    res.status(200).json(await readPlanSetup(family.id, actorId));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.put('/setup', validateBody(setupSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    res.status(200).json(await savePlanSetup(family.id, actorId, req.body));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.put('/setup/exclusions', validateBody(exclusionSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    res.status(200).json(await saveExclusions(family.id, actorId, req.body.items));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.put('/setup/helpers', validateBody(helperSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    res.status(200).json(await savePlanHelpers(family.id, actorId, req.body.memberIds));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/setup/delete', validateBody(requiredPasswordSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    await deleteLegacyPlan(family.id, actorId, req.body.password);
    res.status(200).json(await readPlanSetup(family.id, actorId));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/setup/confirm', async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    res.status(200).json(await confirmPlanSetup(family.id, actorId));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/setup/activate', validateBody(requiredPasswordSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    res.status(200).json(await activatePlanSetup(family.id, actorId, req.body.password));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.get('/', bindFamily(controller.list));
currentLegacyRouter.post('/', validateBody(legacyRuleSchema), bindFamily(controller.create));
currentLegacyRouter.patch('/:ruleId', validateParams(ruleIdSchema), validateBody(updateLegacyRuleSchema), bindFamily(controller.update));
currentLegacyRouter.delete('/:ruleId', validateParams(ruleIdSchema), bindFamily(controller.remove));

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
