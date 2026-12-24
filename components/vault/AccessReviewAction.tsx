import { Pressable, StyleSheet, Text, View } from 'react-native';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';

export function AccessReviewAction({
  reviewed,
  busy,
  onReview,
}: {
  reviewed: boolean;
  busy?: boolean;
  onReview: () => void;
}) {
  if (reviewed) {
    return <Text style={styles.saved}>Access choice saved. This record stays private unless you share it.</Text>;
  }
  return (
    <View style={styles.wrap}>
      <Text style={styles.hint}>You can keep this private. Confirm who can see it so readiness can count your choice.</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="I've reviewed who can access this" disabled={busy} onPress={onReview} style={[styles.button, busy && styles.disabled]}>
        <Text style={styles.label}>I&apos;ve reviewed who can access this</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  hint: { fontFamily: stitchFontFamily, fontSize: 13, lineHeight: 18, color: stitchColors.onSurfaceVariant },
  saved: { fontFamily: stitchFontFamily, fontSize: 13, lineHeight: 18, color: stitchColors.secondary },
  button: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: stitchColors.secondary,
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
  },
  label: { fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '700', color: stitchColors.secondary, textAlign: 'center' },
  disabled: { opacity: 0.6 },
});
