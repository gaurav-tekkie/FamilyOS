import { PrioritySection, type PriorityItem } from '@/components/home/PrioritySection';
import type { AppNotification } from '@/lib/notifications/api';

type NotificationsProps = {
  items: AppNotification[];
  onRead: (item: AppNotification) => void;
  onReadAll: () => void;
};

export function Notifications({ items, onRead, onReadAll }: NotificationsProps) {
  const unread = items.filter((item) => !item.isRead).length;
  const ordered = [...items].sort((left, right) => Number(left.isRead) - Number(right.isRead));
  const cards: PriorityItem[] = ordered.map((item) => ({
    id: item.id,
    title: item.title,
    detail: item.message,
    badges: item.isRead ? [] : ['New'],
    tone: item.isRead ? 'muted' : 'new',
    icon: { ios: 'bell', android: 'notifications' },
    onPress: () => onRead(item),
  }));

  return (
    <PrioritySection
      title="Notifications"
      icon={{ ios: 'bell', android: 'notifications' }}
      aside={unread > 0 ? 'Mark all read' : items.length === 0 ? 'All clear' : `${items.length} read`}
      onAside={unread > 0 ? onReadAll : undefined}
      items={cards}
      empty="Nothing new"
    />
  );
}
