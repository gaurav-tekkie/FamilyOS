import { Pressable, StyleSheet, Text } from 'react-native';

import { stitchColors, stitchFontFamily, stitchOutline } from '@/constants/stitch';

type TopicChipProps = {
  emoji: string;
  label: string;
  active?: boolean;
  onPress: () => void;
};

export function TopicChip({ emoji, label, active = false, onPress }: TopicChipProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        active ? styles.active : styles.idle,
        pressed && styles.pressed,
      ]}>
      <Text style={styles.emoji}>{emoji}</Text>
      <Text style={[styles.label, active && styles.labelActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  idle: {
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderColor: stitchOutline(0.3),
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 1,
    elevation: 1,
  },
  active: {
    backgroundColor: stitchColors.primary,
    borderColor: stitchColors.primary,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  pressed: {
    transform: [{ scale: 0.95 }],
  },
  emoji: {
    fontSize: 14,
    lineHeight: 18,
  },
  label: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  labelActive: {
    color: stitchColors.onPrimary,
  },
});
