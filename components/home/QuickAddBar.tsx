import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily, stitchOutline } from '@/constants/stitch';

type QuickAddBarProps = {
  onPress: () => void;
};

export function QuickAddBar({ onPress }: QuickAddBarProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Quick Add"
      onPress={onPress}
      style={({ pressed }) => [styles.bar, pressed && styles.pressed]}>
      <View style={styles.copy}>
        <View style={styles.icon}>
          <MaterialSymbol ios="plus" android="add" size={18} color={stitchColors.secondary} />
        </View>
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>
            Need to record something new?
          </Text>
          <Text style={styles.detail} numberOfLines={1}>
            Add assets, nominees, policies, or PINs
          </Text>
        </View>
      </View>
      <View style={styles.button}>
        <MaterialSymbol ios="plus" android="add" size={16} color={stitchColors.onSecondary} />
        <Text style={styles.buttonLabel}>Quick Add</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: stitchOutline(0.3),
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  copy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 218, 210, 0.4)',
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  detail: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
    color: stitchColors.onSurfaceVariant,
  },
  button: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: stitchColors.secondary,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  buttonLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '600',
    color: stitchColors.onSecondary,
  },
});
