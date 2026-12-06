import { StyleSheet, Text, View } from 'react-native';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';

export function LegacyPurpose() {
  return (
    <View accessibilityRole="summary" style={styles.card}>
      <Text style={styles.title}>You stay in control</Text>
      <Text style={styles.body}>
        Nothing is shared automatically. You remain in full control. Your information stays private until you choose sharing preferences.
      </Text>
      <Text style={styles.footnote}>
        Use this tab to leave practical guidance for people you trust and keep your family organized.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 16,
    backgroundColor: stitchColors.surfaceContainerLow,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  body: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  footnote: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
});