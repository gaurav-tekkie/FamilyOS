import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireUserId } from '../../utils/http.js';
import { familyLifecycle } from './family-lifecycle.service.js';

export const familyLifecycleRouter = Router();

familyLifecycleRouter.use(authenticate);

familyLifecycleRouter.get('/leave-impact', async (req, res, next) => {
  try {
    res.status(200).json(await familyLifecycle.leaveImpact(requireUserId(req)));
  } catch (error) {
    next(error);
  }
});

familyLifecycleRouter.get('/audit', async (req, res, next) => {
  try {
    res.status(200).json(await familyLifecycle.audit(requireUserId(req)));
  } catch (error) {
    next(error);
  }
});

familyLifecycleRouter.post('/leave', async (req, res, next) => {
  try {
    const confirmation = typeof req.body?.confirmation === 'string' ? req.body.confirmation : '';
    res.status(200).json(await familyLifecycle.leave(requireUserId(req), confirmation));
  } catch (error) {
    next(error);
  }
});

familyLifecycleRouter.post('/transfer-ownership', async (req, res, next) => {
  try {
    const userId = typeof req.body?.userId === 'string' ? req.body.userId : '';
    const memberId = typeof req.body?.memberId === 'string' ? req.body.memberId : '';
    res.status(200).json(await familyLifecycle.transferOwnership(requireUserId(req), { userId, memberId }));
  } catch (error) {
    next(error);
  }
});

familyLifecycleRouter.post('/dissolve', async (req, res, next) => {
  try {
    const confirmation = typeof req.body?.confirmation === 'string' ? req.body.confirmation : '';
    res.status(200).json(await familyLifecycle.dissolve(requireUserId(req), confirmation));
  } catch (error) {
    next(error);
  }
});
