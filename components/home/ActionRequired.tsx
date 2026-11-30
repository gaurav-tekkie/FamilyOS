import { router } from 'expo-router';

import { PrioritySection, type PriorityItem, type PriorityTone } from '@/components/home/PrioritySection';
import type { UpcomingTask } from '@/lib/dashboard/types';

const SEVERITY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;

export function ActionRequired({ tasks }: { tasks: UpcomingTask[] }) {
  const ordered = [...tasks].sort((left, right) => SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity]);
  const items: PriorityItem[] = ordered.map((task) => ({
    id: `${task.source}-${task.id}`,
    title: task.title,
    detail: task.dueDate ? `${task.detail} · ${task.dueDate}` : task.detail,
    badges: [task.severity === 'HIGH' ? 'Urgent' : task.severity === 'MEDIUM' ? 'Medium' : 'Soon'],
    tone: toneFor(task.severity),
    icon: task.source === 'asset'
      ? { ios: 'building.columns', android: 'account_balance' }
      : { ios: 'checkmark.circle', android: 'task_alt' },
    onPress: () => {
      if (task.vaultGroupId) {
        router.push({ pathname: '/vault-category', params: { id: task.vaultGroupId } });
        return;
      }
      router.push(task.source === 'finding' ? '/readiness' : '/vault');
    },
  }));

  return (
    <PrioritySection
      title="Action Required"
      icon={{ ios: 'exclamationmark.circle', android: 'error' }}
      aside={tasks.length === 0 ? 'All clear' : `${tasks.length} pending`}
      onAside={tasks.length > 0 ? () => router.push('/vault') : undefined}
      items={items}
      empty="Nothing needs attention right now."
    />
  );
}

function toneFor(severity: UpcomingTask['severity']): PriorityTone {
  if (severity === 'HIGH') return 'alert';
  return 'muted';
}
