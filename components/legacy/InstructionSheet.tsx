import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { FormSheet } from '@/components/ui/FormSheet';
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
  const [title, setTitle] = useState(initial?.title ?? '');
  const [text, setText] = useState(initial?.instructionText ?? '');
  const [category, setCategory] = useState<InstructionCategory>(initial?.category ?? 'FAMILY');
  const [trigger, setTrigger] = useState(initial?.releaseTrigger ?? triggers?.[0] ?? 'MANUAL');
  const [localError, setLocalError] = useState<string | null>(null);

  return (
    <FormSheet visible={visible} onClose={onClose} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
          <View style={styles.header}>
            <Text style={styles.heading}>{heading}</Text>
            <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} hitSlop={8} style={styles.close}>
              <MaterialSymbol ios="xmark" android="close" size={22} color={stitchColors.onSurfaceVariant} />
            </Pressable>
          </View>
          <ScrollView style={styles.formScroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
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
          </ScrollView>
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: stitchColors.surface, padding: 20, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  heading: { flex: 1, fontFamily: stitchFontFamily, fontSize: 20, fontWeight: '700', color: stitchColors.onSurface },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  formScroll: { flex: 1 },
  form: { gap: 10, paddingBottom: 12 },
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
