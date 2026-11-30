import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { instructionCategories, type InstructionCategory } from '@/lib/instructions/api';

export type InstructionDraft = {
  title: string;
  instructionText: string;
  category: InstructionCategory;
  releaseTrigger?: string;
};

type InstructionSheetProps = {
  visible: boolean;
  heading?: string;
  saveLabel?: string;
  initial?: InstructionDraft | null;
  triggers?: readonly string[];
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (draft: InstructionDraft) => void;
};

export function InstructionSheet({ visible, heading = 'Add a guide', saveLabel = 'Save guide', initial, triggers, busy, error, onClose, onSave }: InstructionSheetProps) {
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [category, setCategory] = useState<InstructionCategory>('FAMILY');
  const [trigger, setTrigger] = useState(triggers?.[0] ?? 'MANUAL');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setTitle(initial?.title ?? '');
    setText(initial?.instructionText ?? '');
    setCategory(initial?.category ?? 'FAMILY');
    setTrigger(initial?.releaseTrigger ?? triggers?.[0] ?? 'MANUAL');
    setLocalError(null);
  }, [visible, initial, triggers]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]} onPress={() => {}}>
          <Text style={styles.heading}>{heading}</Text>
          <TextInput accessibilityLabel="Title" value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor={stitchColors.onSurfaceVariant} style={styles.input} />
          <TextInput
            accessibilityLabel="Instruction"
            value={text}
            onChangeText={setText}
            placeholder="What should the family do?"
            placeholderTextColor={stitchColors.onSurfaceVariant}
            multiline
            style={[styles.input, styles.multiline]}
          />
          {triggers ? (
            <View style={styles.categories}>
              {triggers.map((item) => (
                <Pressable key={item} accessibilityLabel={`Release trigger ${item}`} accessibilityRole="button" accessibilityState={{ selected: trigger === item }} onPress={() => setTrigger(item)} style={[styles.chip, trigger === item && styles.chipActive]}>
                  <Text style={[styles.chipLabel, trigger === item && styles.chipLabelActive]}>{item}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View style={styles.categories}>
            {instructionCategories.map((item) => (
              <Pressable key={item} accessibilityLabel={`Category ${item}`} accessibilityRole="button" accessibilityState={{ selected: category === item }} onPress={() => setCategory(item)} style={[styles.chip, category === item && styles.chipActive]}>
                <Text style={[styles.chipLabel, category === item && styles.chipLabelActive]}>{item}</Text>
              </Pressable>
            ))}
          </View>
          {localError || error ? <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>{localError || error}</Text> : null}
          <Pressable
            accessibilityRole="button"
            disabled={busy}
            onPress={() => {
              if (!title.trim() || !text.trim()) {
                setLocalError('Enter a title and the instruction');
                return;
              }
              onSave({ title: title.trim(), instructionText: text.trim(), category, releaseTrigger: triggers ? trigger : undefined });
            }}
            style={styles.save}>
            <Text style={styles.saveLabel}>{busy ? 'Saving...' : saveLabel}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(27, 28, 26, 0.4)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: stitchColors.surface, padding: 20, gap: 10 },
  heading: { fontFamily: stitchFontFamily, fontSize: 20, fontWeight: '700', color: stitchColors.onSurface },
  input: { borderRadius: 12, backgroundColor: stitchColors.surfaceContainerLowest, paddingHorizontal: 14, paddingVertical: 12, fontFamily: stitchFontFamily, fontSize: 16, color: stitchColors.onSurface },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: stitchColors.surfaceContainer },
  chipActive: { backgroundColor: stitchColors.primaryContainer },
  chipLabel: { fontFamily: stitchFontFamily, fontSize: 11, fontWeight: '700', color: stitchColors.onSurface },
  chipLabelActive: { color: stitchColors.surface },
  error: { fontFamily: stitchFontFamily, fontSize: 13, color: stitchColors.secondary },
  save: { borderRadius: 14, backgroundColor: stitchColors.secondary, alignItems: 'center', paddingVertical: 14 },
  saveLabel: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: stitchColors.onSecondary },
});
