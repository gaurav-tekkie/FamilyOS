import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily, stitchOutline } from '@/constants/stitch';
import { quickAddChoices, type QuickAddChoice } from '@/lib/vault/quick-add';

type QuickAddTarget = 'family' | 'legacy' | QuickAddChoice;

type QuickAddSheetProps = {
  visible: boolean;
  documentsOnly?: boolean;
  onClose: () => void;
  onChoose: (target: QuickAddTarget) => void;
};

const PLACES: { target: 'family' | 'legacy'; label: string; detail: string }[] = [
  { target: 'family', label: 'Family member', detail: 'Add a person, guardian, or executor' },
  { target: 'legacy', label: 'Legacy guide', detail: 'Add an instruction or release rule' },
];

export function QuickAddSheet({ visible, documentsOnly = false, onClose, onChoose }: QuickAddSheetProps) {
  const insets = useSafeAreaInsets();
  const choices = documentsOnly
    ? quickAddChoices().filter((choice) => choice.kind === 'document')
    : quickAddChoices();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]} onPress={() => {}}>
          <View style={styles.header}>
            <View style={styles.heading}>
              <View style={styles.icon}>
                <MaterialSymbol ios="plus.circle" android="add_circle" size={20} color={stitchColors.secondary} />
              </View>
              <View style={styles.titles}>
                <Text style={styles.title}>{documentsOnly ? 'Upload Document' : 'Quick Add Record'}</Text>
                <Text style={styles.subtitle}>
                  {documentsOnly ? 'Choose the kind of document to file' : 'Select a category to securely safeguard in Family OS'}
                </Text>
              </View>
            </View>
            <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={styles.close}>
              <MaterialSymbol ios="xmark" android="close" size={20} color={stitchColors.onSurface} />
            </Pressable>
          </View>
          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
            {documentsOnly ? null : PLACES.map((choice) => (
              <Pressable key={choice.target} accessibilityRole="button" onPress={() => onChoose(choice.target)} style={styles.choice}>
                <Text style={styles.choiceLabel}>{choice.label}</Text>
                <Text style={styles.choiceDetail}>{choice.detail}</Text>
              </Pressable>
            ))}
            {choices.map((choice) => (
              <Pressable key={choice.id} accessibilityRole="button" onPress={() => onChoose(choice)} style={styles.choice}>
                <Text style={styles.choiceLabel}>{choice.label}</Text>
                <Text style={styles.choiceDetail}>{choice.kind === 'asset' ? 'Record the account and its details' : 'File this kind of document'}</Text>
              </Pressable>
            ))}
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
    backgroundColor: 'rgba(48, 49, 46, 0.6)',
  },
  sheet: {
    maxHeight: '90%',
    padding: 20,
    gap: 16,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderTopWidth: 1,
    borderTopColor: stitchOutline(0.3),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: stitchColors.surfaceContainerHigh,
  },
  heading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 218, 210, 0.4)',
  },
  titles: {
    flex: 1,
    minWidth: 0,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.09,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  subtitle: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
    color: stitchColors.onSurfaceVariant,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.surfaceContainer,
  },
  body: {
    maxHeight: 420,
  },
  bodyContent: {
    gap: 8,
  },
  choice: {
    gap: 2,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: stitchOutline(0.3),
  },
  choiceLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  choiceDetail: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    color: stitchColors.onSurfaceVariant,
  },
});
