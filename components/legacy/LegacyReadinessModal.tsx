import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { LegacyStatus } from '@/lib/dashboard/types';
import {
  friendlySafeguardLabel,
  legacyProgressSubtitle,
  legacyRecommendedProgress,
  readinessModalTitle,
} from '@/lib/legacy/ux';

const EMERALD = '#059669';

type LegacyReadinessModalProps = {
  visible: boolean;
  onClose: () => void;
  status: LegacyStatus | null;
};

export function LegacyReadinessModal({ visible, onClose, status }: LegacyReadinessModalProps) {
  const progress = legacyRecommendedProgress(status);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}} accessibilityViewIsModal>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.heading}>
              {readinessModalTitle(progress)}
            </Text>
            <Pressable accessibilityLabel="Close checklist" accessibilityRole="button" onPress={onClose} hitSlop={8}>
              <MaterialSymbol ios="xmark" android="close" size={18} color={stitchColors.onSurfaceVariant} />
            </Pressable>
          </View>
          <Text style={styles.progressLine}>{legacyProgressSubtitle(progress)}</Text>
          <ScrollView contentContainerStyle={styles.content}>
            {progress.total === 0 ? (
              <Text style={styles.emptyNote}>
                As you add helpers, instructions, and sharing preferences, steps will show up here.
              </Text>
            ) : null}
            {progress.completed.length > 0 ? (
              <View accessible accessibilityRole="none" style={styles.block}>
                <Text style={styles.blockTitle}>Completed</Text>
                {progress.completed.map((item) => (
                  <View key={item.id} style={styles.row}>
                    <MaterialSymbol ios="checkmark.circle.fill" android="check_circle" size={20} color={EMERALD} />
                    <Text style={styles.rowLabel}>{friendlySafeguardLabel(item)}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            {progress.remaining.length > 0 ? (
              <View accessible accessibilityRole="none" style={styles.block}>
                <Text style={styles.blockTitle}>Still to do</Text>
                {progress.remaining.map((item) => (
                  <View key={item.id} style={styles.row}>
                    <MaterialSymbol ios="circle" android="radio_button_unchecked" size={18} color={stitchColors.outlineVariant} />
                    <Text style={styles.rowLabel}>{friendlySafeguardLabel(item)}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(27, 28, 26, 0.4)',
  },
  sheet: {
    maxHeight: '80%',
    gap: 8,
    padding: 20,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: stitchColors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  heading: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  progressLine: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
  content: {
    gap: 16,
    paddingBottom: 8,
  },
  emptyNote: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: stitchColors.onSurfaceVariant,
  },
  block: {
    gap: 10,
  },
  blockTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: stitchColors.onSurface,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 44,
  },
  rowLabel: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: stitchColors.onSurface,
  },
});