import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { TopicChip } from '@/components/stitch/TopicChip';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { ASK_TOPICS, type AskTopic, type AskTopicId } from '@/lib/ai/topics';

const TOPIC_LOOK: Record<AskTopicId, { ios: SFSymbol; android: AndroidSymbol; color: string }> = {
  emergency: { ios: 'light.beacon.max', android: 'emergency', color: '#C45C26' },
  insurance: { ios: 'checkmark.shield', android: 'verified_user', color: '#C45C26' },
  will: { ios: 'doc.text', android: 'description', color: '#8A6A2F' },
  property: { ios: 'house', android: 'home', color: '#1F7A6B' },
  banking: { ios: 'building.columns', android: 'account_balance', color: '#1F7A6B' },
  school: { ios: 'graduationcap', android: 'school', color: '#C45C26' },
  pets: { ios: 'pawprint', android: 'pets', color: '#8A6A2F' },
  travel: { ios: 'airplane', android: 'flight', color: '#3D5A80' },
};

const ORDER_KEY = 'ask.topicOrder';
const DEFAULT_ORDER = ASK_TOPICS.map((topic) => topic.id);

type AskTopicChipsProps = {
  activeId: AskTopicId | null;
  onSelect: (topic: AskTopic) => void;
};

export function AskTopicChips({ activeId, onSelect }: AskTopicChipsProps) {
  const [order, setOrder] = useState<AskTopicId[]>(DEFAULT_ORDER);
  const [reordering, setReordering] = useState(false);
  const topics = order
    .map((id) => ASK_TOPICS.find((topic) => topic.id === id))
    .filter((topic): topic is AskTopic => Boolean(topic));

  useEffect(() => {
    void readOrder().then((saved) => {
      if (saved) setOrder(saved);
    });
  }, []);

  function move(id: AskTopicId, direction: -1 | 1) {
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
        <Text style={styles.title}>Browse by Topic</Text>
        <Pressable accessibilityRole="button" onPress={() => setReordering((current) => !current)} style={({ pressed }) => pressed && styles.reorderPressed}>
          <Text style={styles.reorder}>{reordering ? 'Done' : 'Reorder'}</Text>
        </Pressable>
      </View>
      {reordering ? (
        <View style={styles.list}>
          {topics.map((topic, index) => (
            <View key={topic.id} style={styles.reorderRow}>
              <Text style={styles.reorderLabel}>{topic.label}</Text>
              <View style={styles.moves}>
                <Move label="Move earlier" icon={{ ios: 'chevron.up', android: 'expand_less' }} disabled={index === 0} onPress={() => move(topic.id, -1)} />
                <Move label="Move later" icon={{ ios: 'chevron.down', android: 'expand_more' }} disabled={index === topics.length - 1} onPress={() => move(topic.id, 1)} />
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.topics}>
          {topics.map((topic) => (
            <TopicChip
              key={topic.id}
              ios={TOPIC_LOOK[topic.id].ios}
              android={TOPIC_LOOK[topic.id].android}
              color={TOPIC_LOOK[topic.id].color}
              label={topic.label}
              active={topic.id === activeId}
              onPress={() => onSelect(topic)}
            />
          ))}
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

function savedOrder(value: string | null): AskTopicId[] | null {
  if (!value) return null;
  const parsed = JSON.parse(value) as unknown;
  if (!Array.isArray(parsed)) return null;
  const known = new Set<string>(DEFAULT_ORDER);
  const next = parsed.filter((id): id is AskTopicId => typeof id === 'string' && known.has(id));
  for (const id of DEFAULT_ORDER) {
    if (!next.includes(id)) next.push(id);
  }
  return next;
}

async function readOrder(): Promise<AskTopicId[] | null> {
  try {
    const value = Platform.OS === 'web' ? globalThis.localStorage?.getItem(ORDER_KEY) ?? null : await SecureStore.getItemAsync(ORDER_KEY);
    return savedOrder(value);
  } catch {
    return null;
  }
}

async function writeOrder(order: AskTopicId[]): Promise<void> {
  const value = JSON.stringify(order);
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(ORDER_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(ORDER_KEY, value);
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  title: {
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
    paddingHorizontal: 20,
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
  topics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 4,
    gap: 8,
  },
});
