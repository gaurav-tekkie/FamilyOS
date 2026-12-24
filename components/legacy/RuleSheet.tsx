import { useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormSheet } from '@/components/ui/FormSheet';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { LegacyReleaseRule, ReleaseStatus } from '@/lib/legacy/api';

const STATUSES: { value: ReleaseStatus; label: string }[] = [
  { value: 'ACTIVE', label: 'On' },
  { value: 'PAUSED', label: 'Paused' },
  { value: 'DISABLED', label: 'Off' },
];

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
  const [opened, setOpened] = useState(false);
  const ruleKey = `${rule?.inactivityDays ?? ''}:${rule?.requiredApprovals ?? ''}:${rule?.ownerReleaseEnabled ?? ''}:${rule?.status ?? ''}`;
  const [loadedRuleKey, setLoadedRuleKey] = useState(ruleKey);

  if (visible && (!opened || loadedRuleKey !== ruleKey)) {
    setOpened(true);
    setLoadedRuleKey(ruleKey);
    setDays(rule?.inactivityDays == null ? '' : String(rule.inactivityDays));
    setApprovals(rule ? String(rule.requiredApprovals) : '');
    setOwnerRelease(rule?.ownerReleaseEnabled ?? false);
    setStatus(rule?.status ?? null);
    setLocalError(null);
  } else if (!visible && opened) {
    setOpened(false);
  }

  return (
    <FormSheet visible={visible} onClose={onClose} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
          <Text style={styles.heading}>{rule ? 'Update sharing preferences' : 'Set sharing preferences'}</Text>
          <Text style={styles.fieldHint}>If I stop checking in — days without a check-in (leave blank to skip)</Text>
          <TextInput
            accessibilityLabel="Days without check-in"
            value={days}
            onChangeText={setDays}
            keyboardType="number-pad"
            placeholder="e.g. 30"
            placeholderTextColor={stitchColors.onSurfaceVariant}
            style={styles.input}
          />
          <Text style={styles.fieldHint}>Trusted helpers who must agree before sharing</Text>
          <TextInput
            accessibilityLabel="Number of trusted helpers who must agree"
            value={approvals}
            onChangeText={setApprovals}
            keyboardType="number-pad"
            placeholder="0 if not needed"
            placeholderTextColor={stitchColors.onSurfaceVariant}
            style={styles.input}
          />
          <View style={styles.row}>
            <Text style={styles.switchLabel}>Only when I approve sharing</Text>
            <Switch
              accessibilityLabel="Only when I approve sharing"
              accessibilityState={{ checked: ownerRelease }}
              value={ownerRelease}
              onValueChange={setOwnerRelease}
            />
          </View>
          <Text style={styles.fieldHint}>Sharing status</Text>
          <View style={styles.categories}>
            {STATUSES.map((item) => (
              <Pressable
                key={item.value}
                accessibilityLabel={`Sharing ${item.label}`}
                accessibilityRole="button"
                accessibilityState={{ selected: status === item.value }}
                onPress={() => setStatus(item.value)}
                style={[styles.chip, status === item.value && styles.chipActive]}>
                <Text style={[styles.chipLabel, status === item.value && styles.chipLabelActive]}>{item.label}</Text>
              </Pressable>
            ))}
          </View>
          {localError || error ? (
            <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>
              {localError || error}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={busy ? 'Saving sharing preferences' : 'Save sharing preferences'}
            disabled={busy}
            onPress={() => {
              const requiredApprovals = Number(approvals);
              const inactivityDays = days.trim() === '' ? null : Number(days);
              if (!status) {
                setLocalError('Choose a sharing status');
                return;
              }
              if (!Number.isInteger(requiredApprovals) || requiredApprovals < 0) {
                setLocalError('Helper count must be a whole number');
                return;
              }
              if (inactivityDays !== null && (!Number.isInteger(inactivityDays) || inactivityDays < 0)) {
                setLocalError('Days must be a whole number');
                return;
              }
              onSave({ inactivityDays, requiredApprovals, ownerReleaseEnabled: ownerRelease, status });
            }}
            style={styles.save}>
            <Text style={styles.saveLabel}>{busy ? 'Saving...' : 'Save preferences'}</Text>
          </Pressable>
          {onDelete ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Delete sharing preferences" disabled={busy} onPress={onDelete}>
              <Text style={styles.delete}>Remove preferences</Text>
            </Pressable>
          ) : null}
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: stitchColors.surface, padding: 20, gap: 10 },
  heading: { fontFamily: stitchFontFamily, fontSize: 20, fontWeight: '700', color: stitchColors.onSurface },
  fieldHint: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '500', color: stitchColors.onSurfaceVariant },
  switchLabel: { flex: 1, fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '600', color: stitchColors.onSurface, marginRight: 8 },
  input: {
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: stitchFontFamily,
    fontSize: 16,
    color: stitchColors.onSurface,
  },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: stitchColors.surfaceContainer, minHeight: 44, justifyContent: 'center' },
  chipActive: { backgroundColor: stitchColors.primaryContainer },
  chipLabel: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '600', color: stitchColors.onSurface },
  chipLabelActive: { color: stitchColors.onPrimary },
  error: { fontFamily: stitchFontFamily, fontSize: 13, color: stitchColors.secondary },
  save: { borderRadius: 14, backgroundColor: stitchColors.secondary, alignItems: 'center', paddingVertical: 14, minHeight: 48 },
  saveLabel: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: stitchColors.onSecondary },
  delete: { textAlign: 'center', fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '600', color: stitchColors.onSurfaceVariant },
});