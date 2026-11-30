import { Router } from 'express';
import { NotificationController } from '../controller/notifications.controller.js';
import { familyRepository } from '../repository/families.repository.js';
import { notificationRepository } from '../repository/notifications.repository.js';
import { userRepository } from '../repository/user.repository.js';
import { authenticate } from '../security/authenticate.js';
import { FamilyService } from '../service/families.service.js';
import { NotificationService } from '../service/notifications.service.js';
import { validateBody, validateParams, validateQuery } from '../validation/auth.validation.js';
import {
  createNotificationSchema,
  familyParamsSchema,
  notificationListQuerySchema,
  notificationParamsSchema,
  updateNotificationSchema,
} from '../validation/notifications.validation.js';

const notifications = new NotificationService(
  notificationRepository,
  new FamilyService(familyRepository, userRepository),
  familyRepository,
);
const controller = new NotificationController(notifications);

export const notificationsRouter = Router();
notificationsRouter.use(authenticate);
notificationsRouter.get('/:familyId/notifications', validateParams(familyParamsSchema), validateQuery(notificationListQuerySchema), controller.list);
notificationsRouter.post('/:familyId/notifications/read', validateParams(familyParamsSchema), controller.markAllRead);
notificationsRouter.post('/:familyId/notifications', validateParams(familyParamsSchema), validateBody(createNotificationSchema), controller.create);
notificationsRouter.patch('/:familyId/notifications/:notificationId', validateParams(notificationParamsSchema), validateBody(updateNotificationSchema), controller.update);
notificationsRouter.delete('/:familyId/notifications/:notificationId', validateParams(notificationParamsSchema), controller.remove);
