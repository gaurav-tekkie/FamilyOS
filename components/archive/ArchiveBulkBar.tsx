import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';

type ArchiveBulkBarProps = {
  total: number;
  selectedCount: number;
  disabled?: boolean;
  onToggleAll: () => void;
  onDeleteSelected: () => void;
};

export function ArchiveBulkBar({ total, selectedCount, disabled, onToggleAll, onDeleteSelected }: ArchiveBulkBarProps) {
  if (total === 0) return null;
  const allSelected = selectedCount === total;
  const canDelete = !disabled && selectedCount > 0;
  return (
    <View style={styles.bar}>
      <Pressable accessibilityRole="button" disabled={disabled} onPress={onToggleAll}>
        <Text style={styles.link}>{allSelected ? 'Clear' : 'Select all'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={!canDelete} onPress={onDeleteSelected}>
        <Text style={[styles.delete, !canDelete && styles.disabled]}>Delete all</Text>
      </Pressable>
    </View>
  );
}

export function ArchiveCheck({ selected, label, onPress }: { selected: boolean; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.check, selected && styles.checkOn]}>
      {selected ? <MaterialSymbol ios="checkmark" android="check" size={14} color={stitchColors.onPrimary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  link: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', color: stitchColors.secondary },
  delete: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', color: stitchColors.error },
  disabled: { opacity: 0.4 },
  check: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: stitchColors.outline,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.surface,
  },
  checkOn: {
    borderColor: stitchColors.primaryContainer,
    backgroundColor: stitchColors.primaryContainer,
  },
});
