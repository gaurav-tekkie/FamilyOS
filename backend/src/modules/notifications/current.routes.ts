import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/authenticate.js';
import { validateParams, validateQuery } from '../../middleware/validate.js';
import { requireUserId } from '../../utils/http.js';
import { familyService } from '../families/index.js';
import { NotificationController } from './notifications.controller.js';
import { notificationService } from './index.js';
import { notificationListQuerySchema } from './notifications.validation.js';

const controller = new NotificationController(notificationService);
const notificationIdSchema = z.object({ id: z.string().uuid() });

export const currentNotificationsRouter = Router();

currentNotificationsRouter.use(authenticate);
currentNotificationsRouter.get('/', validateQuery(notificationListQuerySchema), bindFamily(controller.list));
currentNotificationsRouter.patch('/read-all', bindFamily(controller.markAllRead));
currentNotificationsRouter.delete('/', bindFamily(controller.clearAll));
currentNotificationsRouter.patch('/:id/read', validateParams(notificationIdSchema), bindFamily(controller.markRead));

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
