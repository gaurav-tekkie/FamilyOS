import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';

export type ReadinessFilter = 'all' | 'documented' | 'attention';

type VaultSummaryProps = {
  total: number;
  documented: number;
  attention: number;
  retrieval: string;
  selected: ReadinessFilter | null;
  onSelect: (filter: ReadinessFilter) => void;
  onRetrieval: () => void;
};

export function VaultSummary({ total, documented, attention, retrieval, selected, onSelect, onRetrieval }: VaultSummaryProps) {
  return (
    <View style={styles.card}>
      <View style={styles.glowWarm} />
      <View style={styles.glowGreen} />
      <View style={styles.content}>
        <View style={styles.top}>
          <View style={styles.badge}>
            <MaterialSymbol ios="lock.shield" android="encrypted" size={15} color={stitchColors.tertiaryFixed} />
            <Text style={styles.badgeLabel}>Family Readiness</Text>
          </View>
          <Text style={styles.protected}>
            {total === 0 ? '0% Protected' : `${Math.round((documented / total) * 100)}% Protected`}
          </Text>
        </View>
        <View style={styles.metrics}>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: selected === 'all' }}
            onPress={() => onSelect('all')}
            style={[styles.metric, selected === 'all' && styles.metricAll]}>
            <Text style={styles.value}>{total}</Text>
            <View style={styles.metricLabelRow}>
              <Text style={styles.metricLabel}>Records</Text>
              <MaterialSymbol ios="arrow.down" android="arrow_downward" size={13} color="rgba(234, 232, 228, 0.7)" />
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: selected === 'documented' }}
            onPress={() => onSelect('documented')}
            style={[styles.metric, styles.metricSplit, selected === 'documented' && styles.metricDocumented]}>
            <View style={styles.valueRow}>
              <Text style={[styles.value, styles.valueGreen]}>{documented}</Text>
              <MaterialSymbol
                ios="checkmark.circle.fill"
                android="check_circle"
                size={18}
                color={stitchColors.tertiaryFixed}
              />
            </View>
            <View style={styles.metricLabelRow}>
              <Text style={styles.metricLabel}>Fully Documented</Text>
              <MaterialSymbol ios="arrow.down" android="arrow_downward" size={13} color={stitchColors.tertiaryFixed} />
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: selected === 'attention', disabled: attention === 0 }}
            disabled={attention === 0}
            onPress={() => onSelect('attention')}
            style={[styles.metric, styles.metricSplit, selected === 'attention' && styles.metricAttention]}>
            <View style={styles.valueRow}>
              <Text style={[styles.value, styles.valueWarm]}>{attention}</Text>
              <MaterialSymbol
                ios="exclamationmark.triangle"
                android="warning"
                size={18}
                color={stitchColors.secondaryFixed}
              />
            </View>
            <View style={styles.metricLabelRow}>
              <Text style={[styles.metricLabel, styles.metricLabelWarm]}>Needs Attention</Text>
              {attention > 0 ? (
                <MaterialSymbol ios="arrow.down" android="arrow_downward" size={13} color={stitchColors.secondaryFixed} />
              ) : null}
            </View>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" onPress={onRetrieval} style={({ pressed }) => [styles.handover, pressed && styles.handoverPressed]}>
          <View style={styles.handoverCopy}>
            <View style={styles.handoverIcon}>
              <MaterialSymbol
                ios="person.crop.circle.badge.checkmark"
                android="shield_person"
                size={18}
                color={stitchColors.secondaryFixed}
              />
            </View>
            <Text style={styles.handoverText} numberOfLines={2}>
              {retrieval}
            </Text>
          </View>
          <MaterialSymbol ios="chevron.right" android="chevron_right" size={18} color={stitchColors.secondaryFixed} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    backgroundColor: stitchColors.primary,
    overflow: 'hidden',
    padding: 16,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 6,
  },
  glowWarm: {
    position: 'absolute',
    width: 192,
    height: 192,
    borderRadius: 96,
    backgroundColor: 'rgba(253, 131, 103, 0.25)',
    top: -48,
    right: -48,
  },
  glowGreen: {
    position: 'absolute',
    width: 192,
    height: 192,
    borderRadius: 96,
    backgroundColor: 'rgba(0, 150, 104, 0.2)',
    bottom: -48,
    left: -48,
  },
  content: {
    gap: 16,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  badgeLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.4,
    fontWeight: '700',
    color: stitchColors.tertiaryFixed,
    textTransform: 'uppercase',
  },
  protected: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: stitchColors.tertiaryFixed,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  metrics: {
    flexDirection: 'row',
    gap: 8,
  },
  metric: {
    flex: 1,
    minWidth: 0,
    padding: 8,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  metricSplit: {
    borderLeftColor: 'rgba(255, 255, 255, 0.15)',
    paddingLeft: 10,
  },
  metricAll: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderColor: stitchColors.surface,
  },
  metricDocumented: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderColor: stitchColors.tertiaryFixed,
  },
  metricAttention: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderColor: stitchColors.secondaryFixed,
  },
  value: {
    fontFamily: stitchFontFamily,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: '700',
    color: stitchColors.onPrimary,
  },
  valueGreen: {
    color: stitchColors.tertiaryFixed,
  },
  valueWarm: {
    color: stitchColors.secondaryFixed,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metricLabelRow: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
  },
  metricLabel: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '700',
    color: stitchColors.surfaceContainerHigh,
    opacity: 0.9,
  },
  metricLabelWarm: {
    color: stitchColors.secondaryFixed,
  },
  handoverPressed: {
    opacity: 0.85,
  },
  handover: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(245, 243, 239, 0.1)',
  },
  handoverCopy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  handoverIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(253, 131, 103, 0.2)',
  },
  handoverText: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onPrimary,
  },
});
