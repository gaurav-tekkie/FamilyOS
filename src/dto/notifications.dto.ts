export const notificationTypes = ['READINESS', 'RENEWAL', 'DOCUMENT', 'EMERGENCY', 'ACCESS', 'SYSTEM'] as const;

export type NotificationResponse = {
  id: string;
  familyId: string;
  userId: string | null;
  notificationType: (typeof notificationTypes)[number];
  title: string;
  message: string;
  relatedEntityType: string | null;
  relatedEntityId: string | null;
  isRead: boolean;
  isDeleted: boolean;
  createdAt: string | null;
};

export type NotificationCreate = {
  userId?: string | null;
  notificationType: NotificationResponse['notificationType'];
  title: string;
  message: string;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
};

export type NotificationUpdate = {
  isRead: boolean;
};
