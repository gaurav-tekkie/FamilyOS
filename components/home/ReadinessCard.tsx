import { Pressable, StyleSheet, Text, View } from 'react-native';

import { ReadinessRing } from '@/components/home/ReadinessRing';
import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';

const TEAL = '#0B4D47';

export function ReadinessCard({
  pending,
  score,
  busy,
  onReview,
  onRecalculate,
}: {
  pending: number;
  score: number | null;
  busy?: boolean;
  onReview?: () => void;
  onRecalculate?: () => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.copy}>
        <View style={styles.titleRow}>
          <MaterialSymbol ios="chart.bar.fill" android="bar_chart" size={18} color={TEAL} />
          <Text style={styles.title}>Family Readiness</Text>
        </View>
        <Text style={styles.quote}>{'"If you are unavailable tomorrow, can your family run smoothly?"'}</Text>
        {pending > 0 ? <Text style={styles.pending}>{pending} pending</Text> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Review Readiness" onPress={onReview} style={styles.button}>
          <MaterialSymbol ios="chevron.right" android="chevron_right" size={16} color="#FFFFFF" />
          <Text style={styles.buttonLabel}>Review Readiness</Text>
        </Pressable>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Recalculate readiness"
        disabled={busy}
        onPress={onRecalculate}
        style={({ pressed }) => [styles.ringButton, pressed && styles.ringPressed, busy && styles.ringBusy]}>
        <ReadinessRing score={score} />
        <Text style={styles.ringHint}>{busy ? 'Updating...' : 'Tap to update'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 16,
    borderRadius: 20,
    backgroundColor: '#E5F3F0',
    overflow: 'hidden',
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  quote: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    color: '#1F3D38',
  },
  pending: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    fontWeight: '600',
    color: TEAL,
  },
  button: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: TEAL,
  },
  buttonLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  ringButton: {
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 6,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: TEAL,
    backgroundColor: '#FFFFFF',
  },
  ringPressed: {
    opacity: 0.75,
  },
  ringBusy: {
    opacity: 0.6,
  },
  ringHint: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    fontWeight: '700',
    color: TEAL,
  },
});
