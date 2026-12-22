import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';

const TEAL = '#0B4D47';

type QuickAddBarProps = {
  onAddRecord: () => void;
  onUploadDocument: () => void;
  onAddTask: () => void;
  onInviteMember: () => void;
};

const ACTIONS = [
  { key: 'record', title: 'Add Record', detail: 'Account, Policy, Property', ios: 'plus.circle' as const, android: 'add_circle' as const, color: '#C45C26' },
  { key: 'upload', title: 'Upload Document', detail: 'ID, Statement, Agreement', ios: 'icloud.and.arrow.up' as const, android: 'cloud_upload' as const, color: TEAL },
  { key: 'task', title: 'Add Task', detail: 'Reminder or To-Do', ios: 'checkmark.square' as const, android: 'check_box' as const, color: TEAL },
  { key: 'invite', title: 'Invite Member', detail: 'Add a family member', ios: 'person.badge.plus' as const, android: 'person_add' as const, color: TEAL },
];

export function QuickAddBar({ onAddRecord, onUploadDocument, onAddTask, onInviteMember }: QuickAddBarProps) {
  const handlers = {
    record: onAddRecord,
    upload: onUploadDocument,
    task: onAddTask,
    invite: onInviteMember,
  };

  return (
    <View style={styles.grid}>
      {ACTIONS.map((action) => (
        <Pressable
          key={action.key}
          accessibilityRole="button"
          accessibilityLabel={action.title}
          onPress={handlers[action.key as keyof typeof handlers]}
          style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
          <MaterialSymbol ios={action.ios} android={action.android} size={26} color={action.color} />
          <Text style={styles.title}>{action.title}</Text>
          <Text style={styles.detail}>{action.detail}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  tile: {
    width: '48%',
    flexGrow: 1,
    minHeight: 118,
    paddingHorizontal: 12,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D8',
    gap: 6,
    alignItems: 'center',
  },
  pressed: {
    opacity: 0.92,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: '#1B1C1A',
    textAlign: 'center',
  },
  detail: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: '#45464D',
    textAlign: 'center',
  },
});
