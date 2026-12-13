import type { NotificationType } from '@prisma/client';
import { familyRepository } from '../families/family.repository.js';
import { notificationRepository } from './notifications.repository.js';

type ActivityInput = {
  familyId: string;
  actorId: string;
  title: string;
  message: string;
  notificationType?: NotificationType;
  relatedEntityType?: string | null;
  relatedEntityId?: string | null;
  audience?: 'actor' | 'family';
};

export async function recordActivity(input: ActivityInput): Promise<void> {
  try {
    const userIds = input.audience === 'actor'
      ? [input.actorId]
      : (await familyRepository.listMemberships(input.familyId)).map((membership) => membership.userId);
    const unique = [...new Set(userIds.filter(Boolean))];
    if (!unique.includes(input.actorId)) unique.push(input.actorId);
    await Promise.all(unique.map((userId) => notificationRepository.create({
      familyId: input.familyId,
      userId,
      notificationType: input.notificationType ?? 'SYSTEM',
      title: input.title,
      message: input.message,
      relatedEntityType: input.relatedEntityType ?? null,
      relatedEntityId: input.relatedEntityId ?? null,
    })));
  } catch {
    // A notice should not undo the change that was already saved.
  }
}
