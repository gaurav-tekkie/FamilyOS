import type { NotificationType } from '@prisma/client';
import { handle, param, queryFlag, requireUserId } from '../../utils/http.js';
import type { NotificationCreate } from './notifications.types.js';
import type { NotificationService } from './notifications.service.js';

export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  list = handle(async (req, res) => {
    const isRead = req.query.isRead === undefined ? undefined : req.query.isRead === 'true';
    res.status(200).json(await this.notifications.list(
      param(req, 'familyId'),
      requireUserId(req),
      queryFlag(req.query.includeDeleted),
      isRead,
      req.query.notificationType as NotificationType | undefined,
    ));
  });

  create = handle(async (req, res) => {
    res.status(201).json(await this.notifications.create(param(req, 'familyId'), requireUserId(req), req.body as NotificationCreate));
  });

  markAllRead = handle(async (req, res) => {
    await this.notifications.markAllRead(param(req, 'familyId'), requireUserId(req));
    res.status(204).send();
  });

  clearAll = handle(async (req, res) => {
    await this.notifications.clearAll(param(req, 'familyId'), requireUserId(req));
    res.status(204).send();
  });

  markRead = handle(async (req, res) => {
    res.status(200).json(await this.notifications.update(param(req, 'familyId'), param(req, 'id'), requireUserId(req), true));
  });

  update = handle(async (req, res) => {
    const body = req.body as { isRead: boolean };
    res.status(200).json(await this.notifications.update(param(req, 'familyId'), param(req, 'notificationId'), requireUserId(req), body.isRead));
  });

  remove = handle(async (req, res) => {
    await this.notifications.remove(param(req, 'familyId'), param(req, 'notificationId'), requireUserId(req));
    res.status(204).send();
  });
}
