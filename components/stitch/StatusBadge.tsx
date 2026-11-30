import { StyleSheet, Text, View } from 'react-native';

import { stitchColors, stitchFontFamily, stitchGreenWash } from '@/constants/stitch';

type StatusBadgeProps = {
  label: string;
  dot?: boolean;
  size?: 'sm' | 'md';
};

export function StatusBadge({ label, dot = false, size = 'md' }: StatusBadgeProps) {
  const compact = size === 'sm';

  return (
    <View style={[styles.badge, compact ? styles.compact : styles.regular]}>
      {dot ? <View style={styles.dot} /> : null}
      <Text style={[styles.label, compact ? styles.labelSm : styles.labelMd]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: stitchGreenWash(0.1),
    borderRadius: 999,
  },
  regular: {
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  compact: {
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: stitchColors.onTertiaryContainer,
  },
  label: {
    fontFamily: stitchFontFamily,
    fontWeight: '600',
    color: stitchColors.onTertiaryContainer,
  },
  labelMd: {
    fontSize: 11,
    lineHeight: 14,
  },
  labelSm: {
    fontSize: 10,
    lineHeight: 13,
  },
});
