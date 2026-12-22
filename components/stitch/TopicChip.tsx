import { Pressable, StyleSheet, Text } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

type TopicChipProps = {
  ios: SFSymbol;
  android: AndroidSymbol;
  color: string;
  label: string;
  active?: boolean;
  onPress: () => void;
};

export function TopicChip({ ios, android, color, label, active = false, onPress }: TopicChipProps) {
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
      <MaterialSymbol ios={ios} android={android} size={16} color={active ? '#FFFFFF' : color} />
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
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  idle: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E7E2D8',
  },
  active: {
    backgroundColor: '#0B4D47',
    borderColor: '#0B4D47',
  },
  pressed: {
    opacity: 0.92,
  },
  label: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  labelActive: {
    color: '#FFFFFF',
  },
});
