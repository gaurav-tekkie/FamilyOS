import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { FormSheet } from '@/components/ui/FormSheet';
import { flow } from '@/constants/flow';
import { stitchFontFamily } from '@/constants/stitch';
import { findingCategories, findingSeverities, type FindingInput } from '@/lib/readiness/api';

type FindingSheetProps = {
  visible: boolean;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (input: FindingInput) => void;
};

export function FindingSheet({ visible, busy, error, onClose, onSave }: FindingSheetProps) {
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [finding, setFinding] = useState('');
  const [severity, setSeverity] = useState<FindingInput['severity']>('MEDIUM');
  const [category, setCategory] = useState<FindingInput['category']>('OTHER');
  const [localError, setLocalError] = useState<string | null>(null);

  return (
    <FormSheet visible={visible} onClose={onClose} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
      <View style={styles.headingRow}>
        <Text style={styles.heading}>Add a finding</Text>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} hitSlop={8}>
          <MaterialSymbol ios="xmark" android="close" size={20} color={flow.muted} />
        </Pressable>
      </View>
      <TextInput value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor={flow.muted} style={styles.input} />
      <TextInput value={finding} onChangeText={setFinding} placeholder="What needs attention?" placeholderTextColor={flow.muted} multiline style={[styles.input, styles.multiline]} />
      <View style={styles.chips}>
        {findingSeverities.map((item) => (
          <Pressable key={item} accessibilityRole="button" onPress={() => setSeverity(item)} style={[styles.chip, severity === item && styles.chipActive]}>
            <Text style={[styles.chipLabel, severity === item && styles.chipLabelActive]}>{item}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.chips}>
        {findingCategories.map((item) => (
          <Pressable key={item} accessibilityRole="button" onPress={() => setCategory(item)} style={[styles.chip, category === item && styles.chipActive]}>
            <Text style={[styles.chipLabel, category === item && styles.chipLabelActive]}>{item}</Text>
          </Pressable>
        ))}
      </View>
      {localError || error ? <Text style={styles.error}>{localError || error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => {
          if (!title.trim() || !finding.trim()) {
            setLocalError('Enter a title and the finding');
            return;
          }
          onSave({ title: title.trim(), finding: finding.trim(), severity, category });
        }}
        style={styles.save}>
        <Text style={styles.saveLabel}>{busy ? 'Saving...' : 'Save finding'}</Text>
      </Pressable>
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: 10, padding: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: flow.cream },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  heading: { flex: 1, fontFamily: stitchFontFamily, fontSize: 20, fontWeight: '700', color: flow.ink },
  input: { borderRadius: 14, borderWidth: 1, borderColor: flow.border, paddingHorizontal: 14, paddingVertical: 12, fontFamily: stitchFontFamily, color: flow.ink, backgroundColor: flow.card },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: flow.card, borderWidth: 1, borderColor: flow.border },
  chipActive: { backgroundColor: flow.teal, borderColor: flow.teal },
  chipLabel: { fontFamily: stitchFontFamily, fontSize: 11, fontWeight: '700', color: flow.ink },
  chipLabelActive: { color: '#FFFFFF' },
  error: { fontFamily: stitchFontFamily, color: '#BA1A1A' },
  save: { alignItems: 'center', borderRadius: 14, backgroundColor: flow.teal, paddingVertical: 14 },
  saveLabel: { fontFamily: stitchFontFamily, fontWeight: '700', color: '#FFFFFF' },
});
