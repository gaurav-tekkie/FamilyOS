import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { LegacyStatus } from '@/lib/dashboard/types';
import {
  legacyProgressSubtitle,
  legacyRecommendedProgress,
  legacyStatusHeadline,
} from '@/lib/legacy/ux';

const EMERALD = '#059669';
const EMERALD_700 = '#047857';
const EMERALD_50 = '#ECFDF5';

type LegacyStatusCardProps = {
  status: LegacyStatus | null;
  onOpenReadiness: () => void;
};

export function LegacyStatusCard({ status, onOpenReadiness }: LegacyStatusCardProps) {
  const progress = legacyRecommendedProgress(status);
  const sharingLabel = status?.armed ? 'Sharing on' : 'You are in control';
  const checklistLabel =
    progress.total === 0
      ? 'View recommended steps'
      : `${progress.met} of ${progress.total} steps done. View checklist`;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <View style={styles.verified}>
            <MaterialSymbol ios="checkmark.seal" android="verified" size={20} color={EMERALD} />
          </View>
          <View style={styles.headingText}>
            <View style={styles.titleRow}>
              <Text style={styles.title}>{legacyStatusHeadline(progress)}</Text>
              <Text style={[styles.badge, !status?.armed && styles.badgeNeutral]}>{sharingLabel}</Text>
            </View>
            <Text style={styles.subtitle}>{legacyProgressSubtitle(progress)}</Text>
          </View>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={checklistLabel}
        onPress={onOpenReadiness}
        style={({ pressed }) => [styles.checklistRow, pressed && styles.checklistPressed]}>
        <MaterialSymbol ios="list.bullet.clipboard" android="checklist" size={20} color={stitchColors.primaryContainer} />
        <View style={styles.checklistCopy}>
          <Text style={styles.checklistTitle}>View checklist</Text>
          <Text style={styles.checklistHint}>Completed and remaining steps</Text>
        </View>
        <MaterialSymbol ios="chevron.right" android="chevron_right" size={18} color={stitchColors.onSurfaceVariant} />
      </Pressable>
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
    gap: 12,
  },
  header: {
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(198, 198, 205, 0.3)',
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  headingText: {
    flex: 1,
    minWidth: 0,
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
    flexWrap: 'wrap',
    gap: 6,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  badge: {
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
  badgeNeutral: {
    backgroundColor: stitchColors.surfaceContainerHigh,
    color: stitchColors.onSurfaceVariant,
  },
  subtitle: {
    marginTop: 4,
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
  checklistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 44,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  checklistPressed: {
    opacity: 0.85,
  },
  checklistCopy: {
    flex: 1,
    minWidth: 0,
  },
  checklistTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  checklistHint: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSurfaceVariant,
  },
  footer: {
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
    backgroundColor: stitchColors.onTertiaryContainer,
  },
  reviewedLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
});