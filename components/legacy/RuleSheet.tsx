import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { LegacyReleaseRule, ReleaseStatus } from '@/lib/legacy/api';

const STATUSES: ReleaseStatus[] = ['ACTIVE', 'PAUSED', 'DISABLED'];

type RuleSheetProps = {
  visible: boolean;
  rule: LegacyReleaseRule | null;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (input: { inactivityDays: number | null; requiredApprovals: number; ownerReleaseEnabled: boolean; status: ReleaseStatus }) => void;
  onDelete?: () => void;
};

export function RuleSheet({ visible, rule, busy, error, onClose, onSave, onDelete }: RuleSheetProps) {
  const insets = useSafeAreaInsets();
  const [days, setDays] = useState('');
  const [approvals, setApprovals] = useState('');
  const [ownerRelease, setOwnerRelease] = useState(false);
  const [status, setStatus] = useState<ReleaseStatus | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setDays(rule?.inactivityDays == null ? '' : String(rule.inactivityDays));
    setApprovals(rule ? String(rule.requiredApprovals) : '');
    setOwnerRelease(rule?.ownerReleaseEnabled ?? false);
    setStatus(rule?.status ?? null);
    setLocalError(null);
  }, [visible, rule]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]} onPress={() => {}}>
          <Text style={styles.heading}>{rule ? 'Update release rule' : 'Create release rule'}</Text>
          <Text style={styles.label}>Inactivity days</Text>
          <TextInput accessibilityLabel="Inactivity days" value={days} onChangeText={setDays} keyboardType="number-pad" placeholder="Days" placeholderTextColor={stitchColors.onSurfaceVariant} style={styles.input} />
          <Text style={styles.label}>Required approvals</Text>
          <TextInput accessibilityLabel="Required approvals" value={approvals} onChangeText={setApprovals} keyboardType="number-pad" placeholder="Approvals" placeholderTextColor={stitchColors.onSurfaceVariant} style={styles.input} />
          <View style={styles.row}>
            <Text style={styles.label}>Owner release</Text>
            <Switch accessibilityLabel="Owner release" accessibilityState={{ checked: ownerRelease }} value={ownerRelease} onValueChange={setOwnerRelease} />
          </View>
          <View style={styles.categories}>
            {STATUSES.map((item) => (
              <Pressable key={item} accessibilityLabel={`Status ${item}`} accessibilityRole="button" accessibilityState={{ selected: status === item }} onPress={() => setStatus(item)} style={[styles.chip, status === item && styles.chipActive]}>
                <Text style={[styles.chipLabel, status === item && styles.chipLabelActive]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          {localError || error ? <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>{localError || error}</Text> : null}
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => {
              const requiredApprovals = Number(approvals);
              const inactivityDays = days.trim() === '' ? null : Number(days);
              if (!status) {
                setLocalError('Choose a status');
                return;
              }
              if (!Number.isInteger(requiredApprovals) || requiredApprovals < 0) {
                setLocalError('Approvals must be a whole number');
                return;
              }
              if (inactivityDays !== null && (!Number.isInteger(inactivityDays) || inactivityDays < 0)) {
                setLocalError('Inactivity days must be a whole number');
                return;
              }
              onSave({ inactivityDays, requiredApprovals, ownerReleaseEnabled: ownerRelease, status });
            }}
            style={styles.save}>
            <Text style={styles.saveLabel}>{busy ? 'Saving...' : 'Save rule'}</Text>
          </Pressable>
          {onDelete ? (
            <Pressable accessibilityRole="button" disabled={busy} onPress={onDelete}>
              <Text style={styles.delete}>Delete rule</Text>
            </Pressable>
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(27, 28, 26, 0.4)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: stitchColors.surface, padding: 20, gap: 10 },
  heading: { fontFamily: stitchFontFamily, fontSize: 20, fontWeight: '700', color: stitchColors.onSurface },
  label: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '600', color: stitchColors.onSurfaceVariant },
  input: { borderRadius: 12, backgroundColor: stitchColors.surfaceContainerLowest, paddingHorizontal: 14, paddingVertical: 12, fontFamily: stitchFontFamily, fontSize: 16, color: stitchColors.onSurface },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: stitchColors.surfaceContainer },
  chipActive: { backgroundColor: stitchColors.primaryContainer },
  chipLabel: { fontFamily: stitchFontFamily, fontSize: 11, fontWeight: '700', color: stitchColors.onSurface },
  chipLabelActive: { color: stitchColors.surface },
  error: { fontFamily: stitchFontFamily, fontSize: 13, color: stitchColors.secondary },
  save: { borderRadius: 14, backgroundColor: stitchColors.secondary, alignItems: 'center', paddingVertical: 14 },
  saveLabel: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: stitchColors.onSecondary },
  delete: { textAlign: 'center', fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '700', color: stitchColors.secondary },
});
