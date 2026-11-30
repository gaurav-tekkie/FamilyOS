import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody, validateParams, validateQuery } from '../../middleware/validate.js';
import { familyRepository } from '../families/family.repository.js';
import { familyService } from '../families/index.js';
import { NotificationController } from './notifications.controller.js';
import { notificationRepository } from './notifications.repository.js';
import { NotificationService } from './notifications.service.js';
import {
  createNotificationSchema,
  familyParamsSchema,
  notificationListQuerySchema,
  notificationParamsSchema,
  updateNotificationSchema,
} from './notifications.validation.js';

export const notificationService = new NotificationService(notificationRepository, familyService, familyRepository);
const controller = new NotificationController(notificationService);

export const notificationsRouter = Router();
notificationsRouter.use(authenticate);
notificationsRouter.get('/:familyId/notifications', validateParams(familyParamsSchema), validateQuery(notificationListQuerySchema), controller.list);
notificationsRouter.post('/:familyId/notifications/read', validateParams(familyParamsSchema), controller.markAllRead);
notificationsRouter.post('/:familyId/notifications', validateParams(familyParamsSchema), validateBody(createNotificationSchema), controller.create);
notificationsRouter.patch('/:familyId/notifications/:notificationId', validateParams(notificationParamsSchema), validateBody(updateNotificationSchema), controller.update);
notificationsRouter.delete('/:familyId/notifications/:notificationId', validateParams(notificationParamsSchema), controller.remove);
