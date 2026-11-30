import type { NotificationType } from '@prisma/client';
import { handle, param, requireUserId } from './request.js';
import type { NotificationCreate, NotificationUpdate } from '../dto/notifications.dto.js';
import { NotificationService } from '../service/notifications.service.js';

export class NotificationController {
  constructor(private readonly notifications: NotificationService) {}

  list = handle(async (req, res) => {
    const isRead = req.query.isRead === undefined ? undefined : req.query.isRead === 'true';
    res.status(200).json(
      await this.notifications.list(
        param(req, 'familyId'),
        requireUserId(req),
        req.query.includeDeleted === 'true',
        isRead,
        req.query.notificationType as NotificationType | undefined,
      ),
    );
  });

  create = handle(async (req, res) => {
    res.status(201).json(await this.notifications.create(param(req, 'familyId'), requireUserId(req), req.body as NotificationCreate));
  });

  markAllRead = handle(async (req, res) => {
    await this.notifications.markAllRead(param(req, 'familyId'), requireUserId(req));
    res.status(204).send();
  });

  update = handle(async (req, res) => {
    const body = req.body as NotificationUpdate;
    res.status(200).json(await this.notifications.update(param(req, 'familyId'), param(req, 'notificationId'), requireUserId(req), body.isRead));
  });

  remove = handle(async (req, res) => {
    await this.notifications.remove(param(req, 'familyId'), param(req, 'notificationId'), requireUserId(req));
    res.status(204).send();
  });
}
