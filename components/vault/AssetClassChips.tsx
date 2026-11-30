import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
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
  const scroller = useRef<ScrollViewInstance>(null);
  const viewport = useRef(0);
  const scrollX = useRef(0);
  const frames = useRef<Partial<Record<AssetChipId, { x: number; width: number }>>>({});
  const chips = order.map((id) => CHIPS.find((chip) => chip.id === id)).filter((chip): chip is (typeof CHIPS)[number] => Boolean(chip));

  useEffect(() => {
    void readOrder().then((saved) => {
      if (saved) setOrder(saved);
    });
  }, []);

  function revealNeighbor(id: AssetChipId) {
    onChange(id);
    const index = chips.findIndex((chip) => chip.id === id);
    const width = viewport.current;
    const current = frames.current[id];
    if (index < 0 || width <= 0 || !current) return;

    const next = chips[index + 1] ? frames.current[chips[index + 1].id] : undefined;
    const previous = chips[index - 1] ? frames.current[chips[index - 1].id] : undefined;
    const shown = (frame: { x: number; width: number }) => {
      const left = Math.max(frame.x, scrollX.current);
      const right = Math.min(frame.x + frame.width, scrollX.current + width);
      return Math.max(0, right - left);
    };
    const nextShort = next != null && shown(next) < next.width / 2;
    const previousShort = previous != null && shown(previous) < previous.width / 2;
    const towardNext = current.x + current.width - scrollX.current >= width - (current.x - scrollX.current);

    if (nextShort && (!previousShort || towardNext) && next) {
      scroller.current?.scrollTo({ x: Math.max(0, next.x - width + next.width / 2), animated: true });
      return;
    }
    if (previousShort && previous) {
      scroller.current?.scrollTo({ x: Math.max(0, previous.x + previous.width / 2), animated: true });
    }
  }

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
        <Text style={styles.kicker}>Asset Classes</Text>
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
        <ScrollView
          ref={scroller}
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.scroller}
          contentContainerStyle={styles.row}
          scrollEventThrottle={16}
          onLayout={(event) => {
            viewport.current = event.nativeEvent.layout.width;
          }}
          onScroll={(event) => {
            scrollX.current = event.nativeEvent.contentOffset.x;
          }}>
          {chips.map((chip) => {
            const active = chip.id === activeId;
            return (
              <Pressable
                key={chip.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onLayout={(event) => {
                  frames.current[chip.id] = {
                    x: event.nativeEvent.layout.x,
                    width: event.nativeEvent.layout.width,
                  };
                }}
                onPress={() => revealNeighbor(chip.id)}
                style={[styles.chip, active ? styles.chipActive : chip.tone === 'fixed' ? styles.chipFixed : styles.chipIdle]}>
                <Text style={[styles.chipLabel, active ? styles.chipLabelActive : chip.tone === 'fixed' ? styles.chipLabelFixed : styles.chipLabelIdle]}>
                  {chip.label} ({counts[chip.id]})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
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
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.6,
    fontWeight: '600',
    color: stitchColors.onSurfaceVariant,
    textTransform: 'uppercase',
  },
  reorder: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '600',
    color: stitchColors.secondary,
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
  scroller: {
    flexGrow: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 999,
  },
  chipActive: {
    backgroundColor: stitchColors.primary,
  },
  chipIdle: {
    backgroundColor: stitchColors.surfaceContainer,
  },
  chipFixed: {
    backgroundColor: stitchColors.secondaryFixed,
  },
  chipLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
  },
  chipLabelActive: {
    color: stitchColors.onPrimary,
  },
  chipLabelIdle: {
    color: stitchColors.onSurface,
  },
  chipLabelFixed: {
    color: stitchColors.onSecondaryFixed,
  },
});
