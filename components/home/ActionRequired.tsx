import { router } from 'expo-router';

import { PrioritySection, type PriorityItem, type PriorityTone } from '@/components/home/PrioritySection';
import type { UpcomingTask } from '@/lib/dashboard/types';

const SEVERITY_RANK = { HIGH: 0, MEDIUM: 1, LOW: 2 } as const;

export function ActionRequired({ tasks }: { tasks: UpcomingTask[] }) {
  const openTasks = tasks.filter((task) => task.source !== 'finding' || task.status !== 'RESOLVED');
  const findingCount = openTasks.filter((task) => task.source === 'finding').length;
  const otherTasks = openTasks.filter((task) => task.source !== 'finding');
  const ordered = [...otherTasks].sort((left, right) => SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity]);
  const pendingCount = (findingCount > 0 ? 1 : 0) + ordered.length;
  const items: PriorityItem[] = [
    ...(findingCount > 0 ? [{
      id: 'priority-findings',
      title: 'Priority findings',
      detail: findingCount === 1 ? '1 open finding' : `${findingCount} open findings`,
      badges: [],
      tone: 'alert' as const,
      icon: { ios: 'checklist' as const, android: 'assignment' as const },
      onPress: () => router.push('/readiness'),
    }] : []),
    ...ordered.map((task) => ({
      id: `${task.source}-${task.id}`,
      title: task.title,
      detail: task.dueDate ? `${task.detail} · ${task.dueDate}` : task.detail,
      badges: [task.severity === 'HIGH' ? 'Urgent' : task.severity === 'MEDIUM' ? 'Medium' : 'Soon'],
      tone: toneFor(task.severity),
      icon: task.source === 'asset'
        ? { ios: 'building.columns' as const, android: 'account_balance' as const }
        : { ios: 'checkmark.circle' as const, android: 'task_alt' as const },
      onPress: () => {
        if (task.vaultGroupId) {
          router.push({ pathname: '/vault-category', params: { id: task.vaultGroupId } });
          return;
        }
        router.push('/vault');
      },
    })),
  ];

  return (
    <PrioritySection
      title="Action Required"
      icon={{ ios: 'exclamationmark.circle', android: 'error' }}
      aside={pendingCount === 0 ? 'All clear' : `${pendingCount} Pending`}
      onAside={pendingCount > 0 ? () => router.push(findingCount > 0 && ordered.length === 0 ? '/readiness' : '/vault') : undefined}
      items={items}
      empty="Nothing needs attention right now."
    />
  );
}

function toneFor(severity: UpcomingTask['severity']): PriorityTone {
  if (severity === 'HIGH') return 'alert';
  return 'muted';
}
