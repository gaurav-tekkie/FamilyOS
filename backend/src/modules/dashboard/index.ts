import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { requireUserId } from '../../utils/http.js';
import { familyService } from '../families/index.js';
import { dashboardRepository } from './dashboard.repository.js';
import { DashboardService } from './dashboard.service.js';

export const dashboard = new DashboardService(dashboardRepository, familyService);

export const dashboardRouter = Router();

dashboardRouter.use(authenticate);
dashboardRouter.get('/home', handler((actorId) => dashboard.home(actorId)));
dashboardRouter.get('/vault-metrics', handler((actorId) => dashboard.vaultMetrics(actorId)));
dashboardRouter.get('/vault-summary', handler((actorId) => dashboard.vaultSummary(actorId)));
dashboardRouter.get('/legacy-status', handler((actorId) => dashboard.legacyStatus(actorId)));
dashboardRouter.get('/legacy-roles', handler((actorId) => dashboard.legacyRoles(actorId)));

function handler<T>(load: (actorId: string) => Promise<T>) {
  return async (req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
    try {
      res.status(200).json(await load(requireUserId(req)));
    } catch (error) {
      next(error);
    }
  };
}
