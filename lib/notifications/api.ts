import { api, ApiError } from '@/lib/api/client';

export type AppNotification = {
  id: string;
  familyId: string;
  userId: string | null;
  notificationType: string;
  title: string;
  message: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  isRead: boolean;
  isDeleted: boolean;
  createdAt: string | null;
};

export function listNotifications(): Promise<AppNotification[]> {
  return api<AppNotification[]>('/notifications');
}

export function markNotificationRead(id: string): Promise<AppNotification> {
  return api<AppNotification>(`/notifications/${id}/read`, { method: 'PATCH' });
}

export function markAllNotificationsRead(): Promise<void> {
  return api<void>('/notifications/read-all', { method: 'PATCH' });
}

export function clearAllNotifications(): Promise<void> {
  return api<void>('/notifications', { method: 'DELETE' });
}

export function isMissingFamily(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
