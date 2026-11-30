import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';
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

  useEffect(() => {
    if (!visible) return;
    setTitle('');
    setFinding('');
    setSeverity('MEDIUM');
    setCategory('OTHER');
    setLocalError(null);
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]} onPress={() => {}}>
          <Text style={styles.heading}>Add a finding</Text>
          <TextInput value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor={stitchColors.outline} style={styles.input} />
          <TextInput value={finding} onChangeText={setFinding} placeholder="What needs attention?" placeholderTextColor={stitchColors.outline} multiline style={[styles.input, styles.multiline]} />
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
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(27, 28, 26, 0.4)' },
  sheet: { gap: 10, padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: stitchColors.surface },
  heading: { fontFamily: stitchFontFamily, fontSize: 18, fontWeight: '700', color: stitchColors.onSurface },
  input: { borderRadius: 12, borderWidth: 1, borderColor: stitchColors.outlineVariant, paddingHorizontal: 14, paddingVertical: 12, fontFamily: stitchFontFamily, color: stitchColors.onSurface },
  multiline: { minHeight: 80, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: stitchColors.surfaceContainer },
  chipActive: { backgroundColor: stitchColors.primaryContainer },
  chipLabel: { fontFamily: stitchFontFamily, fontSize: 11, fontWeight: '700', color: stitchColors.onSurface },
  chipLabelActive: { color: stitchColors.onPrimary },
  error: { fontFamily: stitchFontFamily, color: stitchColors.secondary },
  save: { alignItems: 'center', borderRadius: 999, backgroundColor: stitchColors.primaryContainer, paddingVertical: 12 },
  saveLabel: { fontFamily: stitchFontFamily, fontWeight: '700', color: stitchColors.onPrimary },
});
