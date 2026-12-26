import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody } from '../../middleware/validate.js';
import { AppError } from '../../utils/app-error.js';
import { requireUserId } from '../../utils/http.js';
import { readSimulationEnvironment } from './legacy-simulation.guard.js';
import {
  advanceSimulationClock,
  createOrResetScenario,
  evaluateCurrentStage,
  simulateOwnerNotice,
  simulationDashboard,
  simulationStatus,
} from './legacy-simulation.service.js';

const clockSchema = z.object({
  step: z.enum(['MISSED_CHECK_IN', 'AFTER_GRACE', 'AFTER_FINAL', 'EXPIRE_HELPERS']),
});
const noticeSchema = z.object({
  purpose: z.enum(['GRACE_OWNER', 'FINAL_OWNER']),
  outcome: z.enum(['SIMULATED_DELIVERED', 'UNCONFIRMED']),
});

export const legacySimulationRouter = Router();

legacySimulationRouter.use(async (_req, _res, next) => {
  if (process.env.NODE_ENV === 'production') {
    next(new AppError(404, 'Not Found', 'Not found'));
    return;
  }
  next();
});

legacySimulationRouter.use(authenticate);

legacySimulationRouter.get('/status', async (req, res, next) => {
  try {
    res.status(200).json(await simulationStatus(requireUserId(req)));
  } catch (error) {
    next(error);
  }
});

legacySimulationRouter.use(async (_req, _res, next) => {
  const env = await readSimulationEnvironment();
  if (!env.ok) {
    next(new AppError(404, 'Not Found', 'Not found'));
    return;
  }
  next();
});

legacySimulationRouter.post('/scenario', async (req, res, next) => {
  try {
    res.status(200).json(await createOrResetScenario(requireUserId(req)));
  } catch (error) {
    next(error);
  }
});

legacySimulationRouter.get('/dashboard', async (req, res, next) => {
  try {
    res.status(200).json(await simulationDashboard(requireUserId(req)));
  } catch (error) {
    next(error);
  }
});

legacySimulationRouter.post('/clock', validateBody(clockSchema), async (req, res, next) => {
  try {
    res.status(200).json(await advanceSimulationClock(requireUserId(req), req.body.step));
  } catch (error) {
    next(error);
  }
});

legacySimulationRouter.post('/evaluate', async (req, res, next) => {
  try {
    res.status(200).json(await evaluateCurrentStage(requireUserId(req)));
  } catch (error) {
    next(error);
  }
});

legacySimulationRouter.post('/owner-notice', validateBody(noticeSchema), async (req, res, next) => {
  try {
    res.status(200).json(await simulateOwnerNotice(requireUserId(req), req.body.purpose, req.body.outcome));
  } catch (error) {
    next(error);
  }
});
