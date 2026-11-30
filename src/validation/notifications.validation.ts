import { z } from 'zod';
import { notificationTypes } from '../dto/notifications.dto.js';

const uuid = z.string().uuid();

export const notificationListQuerySchema = z.object({
  includeDeleted: z.enum(['true', 'false']).optional(),
  isRead: z.enum(['true', 'false']).optional(),
  notificationType: z.enum(notificationTypes).optional(),
});

export const familyParamsSchema = z.object({ familyId: uuid });
export const notificationParamsSchema = familyParamsSchema.extend({ notificationId: uuid });

export const createNotificationSchema = z.object({
  userId: uuid.nullable().optional(),
  notificationType: z.enum(notificationTypes),
  title: z.string().trim().min(1).max(255),
  message: z.string().trim().min(1),
  relatedEntityType: z.string().trim().max(50).nullable().optional(),
  relatedEntityId: uuid.nullable().optional(),
});

export const updateNotificationSchema = z.object({
  isRead: z.boolean(),
});
