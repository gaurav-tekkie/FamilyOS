import { PrioritySection, type PriorityItem } from '@/components/home/PrioritySection';
import type { AppNotification } from '@/lib/notifications/api';

type NotificationsProps = {
  items: AppNotification[];
  onRead: (item: AppNotification) => void;
  onReadAll: () => void;
  onClearAll: () => void;
};

export function Notifications({ items, onRead, onReadAll, onClearAll }: NotificationsProps) {
  const unread = items.filter((item) => !item.isRead).length;
  const recent = [...items]
    .sort((left, right) => Date.parse(right.createdAt ?? '') - Date.parse(left.createdAt ?? ''))
    .slice(0, 5);
  const cards: PriorityItem[] = recent.map((item) => ({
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
      aside={unread > 0 ? 'Mark as read' : items.length > 0 ? 'Clear all' : 'View All'}
      onAside={unread > 0 ? onReadAll : items.length > 0 ? onClearAll : undefined}
      items={cards}
      empty="No new notifications yet"
    />
  );
}
