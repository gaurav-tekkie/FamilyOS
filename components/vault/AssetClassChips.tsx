import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';

const CHIPS = [
  { id: 'all', label: 'All', tone: 'plain' },
  { id: 'assets', label: 'Assets', tone: 'plain' },
  { id: 'liabilities', label: 'Liabilities', tone: 'fixed' },
  { id: 'financial', label: 'Financial', tone: 'plain' },
  { id: 'mortgages', label: 'Mortgages & Loans', tone: 'plain' },
  { id: 'legal', label: 'Legal & Deeds', tone: 'plain' },
  { id: 'keys', label: 'Emergency Keys', tone: 'plain' },
] as const;

export type AssetChipId = (typeof CHIPS)[number]['id'];

type AssetClassChipsProps = {
  activeId: AssetChipId;
  counts: Record<AssetChipId, number>;
  onChange: (id: AssetChipId) => void;
};

const ORDER_KEY = 'vault.chipOrder';
const DEFAULT_ORDER = CHIPS.map((chip) => chip.id);

export function AssetClassChips({ activeId, counts, onChange }: AssetClassChipsProps) {
  const [order, setOrder] = useState<AssetChipId[]>(DEFAULT_ORDER);
  const [reordering, setReordering] = useState(false);
  const chips = order.map((id) => CHIPS.find((chip) => chip.id === id)).filter((chip): chip is (typeof CHIPS)[number] => Boolean(chip));

  useEffect(() => {
    void readOrder().then((saved) => {
      if (saved) setOrder(saved);
    });
  }, []);

  function move(id: AssetChipId, direction: -1 | 1) {
    setOrder((current) => {
      const index = current.indexOf(id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      void writeOrder(next);
      return next;
    });
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <Text style={styles.kicker}>Browse by Category</Text>
        <Pressable accessibilityRole="button" onPress={() => setReordering((current) => !current)} style={({ pressed }) => pressed && styles.reorderPressed}>
          <Text style={styles.reorder}>{reordering ? 'Done' : 'Reorder'}</Text>
        </Pressable>
      </View>
      {reordering ? (
        <View style={styles.list}>
          {chips.map((chip, index) => (
            <View key={chip.id} style={styles.reorderRow}>
              <Text style={styles.reorderLabel}>{chip.label} ({counts[chip.id]})</Text>
              <View style={styles.moves}>
                <Move label="Move earlier" icon={{ ios: 'chevron.up', android: 'expand_less' }} disabled={index === 0} onPress={() => move(chip.id, -1)} />
                <Move label="Move later" icon={{ ios: 'chevron.down', android: 'expand_more' }} disabled={index === chips.length - 1} onPress={() => move(chip.id, 1)} />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.row}>
          {chips.map((chip) => {
            const active = chip.id === activeId;
            return (
              <Pressable
                key={chip.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => onChange(chip.id)}
                style={[styles.chip, active ? styles.chipActive : styles.chipIdle]}>
                <Text style={[styles.chipLabel, active ? styles.chipLabelActive : styles.chipLabelIdle]}>
                  {chip.label} ({counts[chip.id]})
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

function Move({
  label,
  icon,
  disabled,
  onPress,
}: {
  label: string;
  icon: { ios: 'chevron.up' | 'chevron.down'; android: 'expand_less' | 'expand_more' };
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityLabel={label} accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.move, disabled && styles.moveDisabled]}>
      <MaterialSymbol ios={icon.ios} android={icon.android} size={18} color={disabled ? stitchColors.outline : stitchColors.secondary} />
    </Pressable>
  );
}

function savedOrder(value: string | null): AssetChipId[] | null {
  if (!value) return null;
  const parsed = JSON.parse(value) as unknown;
  if (!Array.isArray(parsed)) return null;
  const known = new Set<string>(DEFAULT_ORDER);
  const next = parsed.filter((id): id is AssetChipId => typeof id === 'string' && known.has(id));
  for (const id of DEFAULT_ORDER) {
    if (!next.includes(id)) next.push(id);
  }
  return next;
}

async function readOrder(): Promise<AssetChipId[] | null> {
  try {
    const value = Platform.OS === 'web' ? globalThis.localStorage?.getItem(ORDER_KEY) ?? null : await SecureStore.getItemAsync(ORDER_KEY);
    return savedOrder(value);
  } catch {
    return null;
  }
}

async function writeOrder(order: AssetChipId[]): Promise<void> {
  const value = JSON.stringify(order);
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(ORDER_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(ORDER_KEY, value);
}

const styles = StyleSheet.create({
  wrap: {
    gap: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kicker: {
    fontFamily: stitchFontFamily,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  reorder: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
    color: '#C45C26',
  },
  reorderPressed: {
    opacity: 0.7,
  },
  list: {
    gap: 8,
  },
  reorderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 6,
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
  },
  reorderLabel: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  moves: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  move: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.surfaceContainer,
  },
  moveDisabled: {
    opacity: 0.4,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipActive: {
    backgroundColor: '#0B4D47',
    borderColor: '#0B4D47',
  },
  chipIdle: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E7E2D8',
  },
  chipLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
  },
  chipLabelActive: {
    color: '#FFFFFF',
  },
  chipLabelIdle: {
    color: '#1B1C1A',
  },
});
