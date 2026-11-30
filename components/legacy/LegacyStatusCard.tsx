import { StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { LegacyStatus } from '@/lib/dashboard/types';

const EMERALD = '#059669';
const EMERALD_700 = '#047857';
const EMERALD_50 = '#ECFDF5';
const SIZE = 44;
const STROKE = 4;
const RADIUS = SIZE / 2;

export function LegacyStatusCard({ status }: { status: LegacyStatus | null }) {
  const safeguards = status?.safeguards ?? [];
  const configured = safeguards.filter((item) => item.met);
  const missing = safeguards.filter((item) => !item.met);
  const progress = status?.score == null ? (safeguards.length === 0 ? 0 : Math.round((configured.length / safeguards.length) * 100)) : Math.round(status.score);
  const rightRotation = progress >= 50 ? '180deg' : `${progress * 3.6}deg`;
  const leftRotation = progress >= 50 ? `${(progress - 50) * 3.6}deg` : '0deg';

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <View style={styles.verified}>
            <MaterialSymbol ios="checkmark.seal" android="verified" size={20} color={EMERALD} />
          </View>
          <View>
            <View style={styles.titleRow}>
              <Text style={styles.title}>Legacy Status</Text>
              <Text style={[styles.armed, !status?.armed && styles.standby]}>{status?.armed ? 'Armed' : 'Standby'}</Text>
            </View>
            <Text style={styles.subtitle}>{configured.length} of {safeguards.length} safeguards configured</Text>
          </View>
        </View>
        <View style={styles.ringRow}>
          <View style={styles.ring}>
            <View style={styles.halfLeft}>
              <View style={[styles.leftFill, { transform: leftTurn(leftRotation) }]} />
            </View>
            <View style={styles.halfRight}>
              <View style={[styles.rightFill, { transform: rightTurn(rightRotation) }]} />
            </View>
            <View style={styles.center}>
              <Text style={styles.percent}>{progress}%</Text>
            </View>
          </View>
          <View>
            <Text style={styles.legacy}>Legacy</Text>
            <Text style={styles.ready}>{status?.armed ? 'Armed' : 'Standby'}</Text>
          </View>
        </View>
      </View>
      <View style={styles.list}>
        {configured.map((item) => (
          <View key={item.id} style={styles.row}>
            <MaterialSymbol ios="checkmark.circle" android="check_circle" size={18} color={EMERALD} />
            <Text style={styles.rowLabel}>{item.label}</Text>
          </View>
        ))}
      </View>
      <View style={styles.missing}>
        <View style={styles.missingHeader}>
          <View style={styles.missingTitle}>
            <MaterialSymbol ios="exclamationmark.circle" android="error_outline" size={15} color={stitchColors.secondary} />
            <Text style={styles.missingLabel}>Missing to reach 100%</Text>
          </View>
          <Text style={styles.pending}>{missing.length} pending</Text>
        </View>
        <View style={styles.chips}>
          {missing.map((item) => (
            <View key={item.id} style={styles.chip}>
              <View style={styles.chipDot} />
              <Text style={styles.chipLabel}>{item.label}</Text>
            </View>
          ))}
        </View>
      </View>
      <View style={styles.footer}>
        <View style={styles.reviewed}>
          <View style={styles.reviewedDot} />
          <Text style={styles.reviewedLabel}>{reviewedLabel(status?.reviewedAt ?? null)}</Text>
        </View>
      </View>
    </View>
  );
}

function reviewedLabel(value: string | null): string {
  if (!value) return 'Not reviewed yet';
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
  if (days <= 0) return 'Last reviewed: today';
  if (days === 1) return 'Last reviewed: 1 day ago';
  return `Last reviewed: ${days} days ago`;
}

function leftTurn(rotate: string) {
  return [{ translateX: RADIUS / 2 }, { rotate }, { translateX: -RADIUS / 2 }];
}

function rightTurn(rotate: string) {
  return [{ translateX: -RADIUS / 2 }, { rotate }, { translateX: RADIUS / 2 }];
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 16,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: 'rgba(198, 198, 205, 0.5)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(198, 198, 205, 0.3)',
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  verified: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  armed: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: EMERALD_50,
    fontFamily: stitchFontFamily,
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '700',
    color: EMERALD_700,
  },
  standby: {
    backgroundColor: stitchColors.surfaceContainerHigh,
    color: stitchColors.onSurfaceVariant,
  },
  subtitle: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
  ringRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ring: {
    width: SIZE,
    height: SIZE,
    borderRadius: RADIUS,
    backgroundColor: stitchColors.surfaceContainerHighest,
    overflow: 'hidden',
  },
  halfLeft: {
    position: 'absolute',
    left: 0,
    width: RADIUS,
    height: SIZE,
    overflow: 'hidden',
  },
  halfRight: {
    position: 'absolute',
    left: RADIUS,
    width: RADIUS,
    height: SIZE,
    overflow: 'hidden',
  },
  leftFill: {
    position: 'absolute',
    left: RADIUS,
    width: RADIUS,
    height: SIZE,
    borderTopLeftRadius: RADIUS,
    borderBottomLeftRadius: RADIUS,
    backgroundColor: stitchColors.secondary,
  },
  rightFill: {
    position: 'absolute',
    left: -RADIUS,
    width: RADIUS,
    height: SIZE,
    borderTopRightRadius: RADIUS,
    borderBottomRightRadius: RADIUS,
    backgroundColor: stitchColors.secondary,
  },
  center: {
    position: 'absolute',
    top: STROKE,
    left: STROKE,
    width: SIZE - STROKE * 2,
    height: SIZE - STROKE * 2,
    borderRadius: (SIZE - STROKE * 2) / 2,
    backgroundColor: stitchColors.surfaceContainerLowest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  percent: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  legacy: {
    fontFamily: stitchFontFamily,
    fontSize: 9,
    lineHeight: 12,
    letterSpacing: 0.45,
    fontWeight: '700',
    color: stitchColors.secondary,
    textTransform: 'uppercase',
    textAlign: 'right',
  },
  ready: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: stitchColors.onSurface,
    textAlign: 'right',
  },
  list: {
    gap: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRadius: 8,
  },
  rowLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: stitchColors.onSurface,
  },
  missing: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(198, 198, 205, 0.3)',
    gap: 8,
  },
  missingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  missingTitle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  missingLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.55,
    fontWeight: '700',
    color: stitchColors.secondary,
    textTransform: 'uppercase',
  },
  pending: {
    fontFamily: stitchFontFamily,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 218, 210, 0.5)',
    borderWidth: 1,
    borderColor: 'rgba(198, 198, 205, 0.3)',
  },
  chipDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: stitchColors.secondary,
  },
  chipLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.onSecondaryFixed,
  },
  footer: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(198, 198, 205, 0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  reviewed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  reviewedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  reviewedLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
  sealed: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: stitchColors.primary,
  },
});
