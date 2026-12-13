import type { Notification, NotificationType, PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const active = { OR: [{ isDeleted: false }, { isDeleted: null }] };

export class NotificationRepository {
  constructor(private readonly db: PrismaClient) {}

  list(familyId: string, userId: string, includeDeleted: boolean, isRead?: boolean, notificationType?: NotificationType): Promise<Notification[]> {
    return this.db.notification.findMany({
      where: {
        familyId,
        userId,
        ...(includeDeleted ? {} : active),
        ...(isRead === undefined ? {} : { isRead }),
        ...(notificationType ? { notificationType } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  findForUser(familyId: string, notificationId: string, userId: string): Promise<Notification | null> {
    return this.db.notification.findFirst({ where: { id: notificationId, familyId, userId, ...active } });
  }

  create(data: {
    familyId: string;
    userId: string | null;
    notificationType: NotificationType;
    title: string;
    message: string;
    relatedEntityType: string | null;
    relatedEntityId: string | null;
  }): Promise<Notification> {
    return this.db.notification.create({ data: { ...data, isDeleted: false, isRead: false } });
  }

  update(id: string, isRead: boolean): Promise<Notification> {
    return this.db.notification.update({ where: { id }, data: { isRead } });
  }

  softDelete(id: string): Promise<Notification> {
    return this.db.notification.update({ where: { id }, data: { isDeleted: true } });
  }

  markAllRead(familyId: string, userId: string): Promise<unknown> {
    return this.db.notification.updateMany({ where: { familyId, userId, ...active }, data: { isRead: true } });
  }

  clearAll(familyId: string, userId: string): Promise<unknown> {
    return this.db.notification.updateMany({ where: { familyId, userId, ...active }, data: { isDeleted: true } });
  }
}

export const notificationRepository = new NotificationRepository(prisma);
