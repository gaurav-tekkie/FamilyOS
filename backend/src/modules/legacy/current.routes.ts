import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams } from '../../middleware/validate.js';
import { param, requireUserId } from '../../utils/http.js';
import { familyService } from '../families/index.js';
import { LegacyController } from './legacy.controller.js';
import { legacyService } from './index.js';
import { cancelVerification, confirmOwnerCheckIn, deleteLegacyPlan, recipientCatalog, rejectUnauthorizedDisputeReview, replaceRecipientBatch, replaceRecipients, reportAccidentalDispute, respondToRequest, verificationStatus } from './legacy-release.service.js';
import { legacyActionNow } from './legacy-simulation.guard.js';
import { recordLegacySimulationAudit } from './legacy-simulation.service.js';
import { activatePlanSetup, confirmPlanSetup, readPlanSetup, saveExclusions, savePlanHelpers, savePlanSetup } from './legacy-setup.service.js';
import { legacyRuleSchema, updateLegacyRuleSchema } from './legacy.validation.js';

const controller = new LegacyController(legacyService);
const ruleIdSchema = z.object({ ruleId: z.string().uuid() });

export const currentLegacyRouter = Router();

const passwordSchema = z.object({ password: z.string().min(1).max(200).optional() });
const requiredPasswordSchema = z.object({ password: z.string().min(1).max(200) });
const confirmationSchema = z.object({
  password: z.string().min(1).max(200).optional(),
  deviceToken: z.string().min(1).max(200).optional(),
}).refine((value) => Boolean(value.password || value.deviceToken), { message: 'Enter your password or confirm with biometrics' });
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
const recipientBatchSchema = z.object({
  password: z.string().min(1).max(200).optional(),
  deviceToken: z.string().min(1).max(200).optional(),
  items: z.array(z.object({
    subjectType: z.enum(['DOCUMENT', 'ASSET', 'CONFIDENTIAL']),
    subjectId: z.string().uuid(),
    memberIds: z.array(z.string().uuid()).max(20),
  })).min(1).max(200),
}).refine((value) => Boolean(value.password || value.deviceToken), { message: 'Enter your password or confirm with biometrics' });
const requestParams = z.object({ requestId: z.string().uuid() });
const correctionParams = z.object({ correctionId: z.string().uuid() });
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
    res.status(200).json(await verificationStatus(family.id, requireUserId(req), await legacyActionNow(family.id)));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/verification/check-in', validateBody(passwordSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    const now = await legacyActionNow(family.id);
    const before = await verificationStatus(family.id, actorId, now);
    await confirmOwnerCheckIn(family.id, actorId, req.body.password, now);
    if (before.state) {
      await recordLegacySimulationAudit(family.id, 'CASE_CANCELLED', 'Simulated owner check-in cancelled verification. Nothing was shared.');
    }
    res.status(200).json(await verificationStatus(family.id, actorId, now));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/verification/cancel', validateBody(passwordSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    const now = await legacyActionNow(family.id);
    await cancelVerification(family.id, actorId, req.body.password, now);
    await recordLegacySimulationAudit(family.id, 'CASE_CANCELLED', 'Simulated owner cancellation ended verification. Nothing was shared.');
    res.status(200).json(await verificationStatus(family.id, actorId, now));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/verification/requests/:requestId', validateParams(requestParams), validateBody(respondSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    const now = await legacyActionNow(family.id);
    await respondToRequest(family.id, actorId, param(req, 'requestId'), req.body.decision, req.body.password, now);
    await recordLegacySimulationAudit(
      family.id,
      req.body.decision === 'DISPUTE' ? 'HELPER_DISPUTED' : 'HELPER_APPROVED',
      req.body.decision === 'DISPUTE' ? 'Simulated helper dispute recorded through the normal approval API.' : 'Simulated helper approval recorded through the normal approval API.',
    );
    res.status(200).json(await verificationStatus(family.id, actorId, now));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/verification/requests/:requestId/mistake', validateParams(requestParams), validateBody(requiredPasswordSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    const now = await legacyActionNow(family.id);
    const correction = await reportAccidentalDispute(family.id, actorId, param(req, 'requestId'), req.body.password, now);
    await recordLegacySimulationAudit(family.id, 'DISPUTE_MISTAKE_REPORTED', 'Simulated helper reported an accidental dispute. The verification remains paused.');
    res.status(200).json(correction);
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/verification/corrections/:correctionId/review', validateParams(correctionParams), validateBody(requiredPasswordSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    await rejectUnauthorizedDisputeReview(family.id, actorId, param(req, 'correctionId'), req.body.password);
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
currentLegacyRouter.put('/verification/recipients/batch', validateBody(recipientBatchSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    await replaceRecipientBatch(family.id, actorId, req.body.items, req.body);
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
currentLegacyRouter.post('/setup/delete', validateBody(confirmationSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    await deleteLegacyPlan(family.id, actorId, req.body);
    res.status(200).json(await readPlanSetup(family.id, actorId));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/setup/confirm', validateBody(confirmationSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    res.status(200).json(await confirmPlanSetup(family.id, actorId, req.body));
  } catch (error) {
    next(error);
  }
});
currentLegacyRouter.post('/setup/activate', validateBody(confirmationSchema), async (req, res, next) => {
  try {
    const actorId = requireUserId(req);
    const family = await familyService.currentFamily(actorId);
    const setup = await activatePlanSetup(family.id, actorId, req.body);
    await recordLegacySimulationAudit(family.id, 'PLAN_ACTIVATED', 'Simulated Legacy plan activated. Nothing was shared.');
    res.status(200).json(setup);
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
