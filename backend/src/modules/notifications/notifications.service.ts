import type { Notification, NotificationType } from '@prisma/client';
import { iso } from '../../utils/http.js';
import { AppError } from '../../utils/app-error.js';
import type { FamilyRepository } from '../families/family.repository.js';
import type { FamilyService } from '../families/family.service.js';
import type { NotificationCreate, NotificationResponse } from './notifications.types.js';
import type { NotificationRepository } from './notifications.repository.js';

export class NotificationService {
  constructor(
    private readonly notifications: NotificationRepository,
    private readonly families: FamilyService,
    private readonly familyRecords: FamilyRepository,
  ) {}

  async list(familyId: string, actorId: string, includeDeleted: boolean, isRead?: boolean, notificationType?: NotificationType): Promise<NotificationResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    return (await this.notifications.list(familyId, actorId, includeDeleted, isRead, notificationType)).map(toNotification);
  }

  async create(familyId: string, actorId: string, input: NotificationCreate): Promise<NotificationResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const userId = input.userId === undefined ? actorId : input.userId;
    if (userId) {
      const membership = await this.familyRecords.findMembership(familyId, userId);
      if (!membership) throw new AppError(400, 'Bad Request', 'User is not a member of this family');
    }
    return toNotification(await this.notifications.create({
      familyId,
      userId,
      notificationType: input.notificationType,
      title: input.title.trim(),
      message: input.message.trim(),
      relatedEntityType: input.relatedEntityType ?? null,
      relatedEntityId: input.relatedEntityId ?? null,
    }));
  }

  async update(familyId: string, notificationId: string, actorId: string, isRead: boolean): Promise<NotificationResponse> {
    await this.families.authorizeMember(familyId, actorId);
    const current = await this.requireOwn(familyId, notificationId, actorId);
    return toNotification(await this.notifications.update(current.id, isRead));
  }

  async remove(familyId: string, notificationId: string, actorId: string): Promise<void> {
    await this.families.authorizeMember(familyId, actorId);
    const current = await this.requireOwn(familyId, notificationId, actorId);
    await this.notifications.softDelete(current.id);
  }

  async markAllRead(familyId: string, actorId: string): Promise<void> {
    await this.families.authorizeMember(familyId, actorId);
    await this.notifications.markAllRead(familyId, actorId);
  }

  async clearAll(familyId: string, actorId: string): Promise<void> {
    await this.families.authorizeMember(familyId, actorId);
    await this.notifications.clearAll(familyId, actorId);
  }

  private async requireOwn(familyId: string, notificationId: string, actorId: string): Promise<Notification> {
    const notification = await this.notifications.findForUser(familyId, notificationId, actorId);
    if (!notification) throw new AppError(404, 'Not Found', 'Notification not found');
    return notification;
  }
}

function toNotification(notification: Notification): NotificationResponse {
  return {
    id: notification.id,
    familyId: notification.familyId,
    userId: notification.userId,
    notificationType: notification.notificationType,
    title: notification.title,
    message: notification.message,
    relatedEntityType: notification.relatedEntityType,
    relatedEntityId: notification.relatedEntityId,
    isRead: notification.isRead ?? false,
    isDeleted: notification.isDeleted ?? false,
    createdAt: iso(notification.createdAt),
  };
}
