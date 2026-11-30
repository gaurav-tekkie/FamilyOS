import { StyleSheet, Text, View } from 'react-native';

import { ReadinessRing } from '@/components/home/ReadinessRing';
import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';

export function ReadinessCard({ pending, score }: { pending: number; score: number | null }) {
  return (
    <View style={styles.card}>
      <View style={styles.copy}>
        <View style={styles.alert}>
          <MaterialSymbol
            ios="bell.badge"
            android="notification_important"
            size={15}
            color={stitchColors.onSecondaryContainer}
          />
          <Text style={styles.alertLabel}>Action Required: {pending} Pending</Text>
        </View>
        <Text style={styles.title}>Family Readiness</Text>
        <Text style={styles.quote}>"If you are unavailable tomorrow, can your family run smoothly?"</Text>
      </View>
      <ReadinessRing score={score} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 16,
    padding: 16,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  alert: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: stitchColors.secondaryContainer,
  },
  alertLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '700',
    color: stitchColors.onSecondaryContainer,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.09,
    fontWeight: '600',
    color: stitchColors.onSurface,
    paddingTop: 4,
  },
  quote: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
    color: stitchColors.onSurfaceVariant,
  },
});
