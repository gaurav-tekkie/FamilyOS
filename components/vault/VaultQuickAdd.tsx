import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { AssetType } from '@/lib/assets/types';
import type { DocumentCategory } from '@/lib/documents/types';
import { quickAddChoices, type QuickAddChoice } from '@/lib/vault/quick-add';

type VaultQuickAddProps = {
  onRecord: (label: string) => void;
  onFile: (kind: DocumentCategory) => void;
  onAsset: (kind: AssetType) => void;
};

export function VaultQuickAdd({ onRecord, onFile, onAsset }: VaultQuickAddProps) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');

  function choose(option: QuickAddChoice) {
    setOpen(false);
    if (option.kind === 'document') {
      onFile(option.documentType);
      return;
    }
    onAsset(option.assetType);
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Quick Add"
        onPress={() => setOpen(true)}
        style={({ pressed }) => [styles.bar, pressed && styles.barPressed]}>
        <View style={styles.barCopy}>
          <View style={styles.barIcon}>
            <MaterialSymbol ios="plus" android="add" size={22} color={stitchColors.secondary} />
          </View>
          <View style={styles.barText}>
            <Text style={styles.barTitle} numberOfLines={1}>
              Need to record something new?
            </Text>
            <Text style={styles.barDetail} numberOfLines={1}>
              Add assets, nominees, policies, keys...
            </Text>
          </View>
        </View>
        <View style={styles.barButton}>
          <MaterialSymbol ios="plus" android="add" size={16} color={stitchColors.onSecondary} />
          <Text style={styles.barButtonLabel}>Quick Add</Text>
        </View>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]} onPress={() => {}}>
            <View style={styles.header}>
              <View style={styles.heading}>
                <View style={styles.headerIcon}>
                  <MaterialSymbol ios="plus.circle" android="add_circle" size={20} color={stitchColors.secondary} />
                </View>
                <View style={styles.headerText}>
                  <Text style={styles.headerTitle}>Quick Add to Vault</Text>
                  <Text style={styles.headerDetail}>Select what you would like to record or deposit</Text>
                </View>
              </View>
              <Pressable
                accessibilityLabel="Close modal"
                accessibilityRole="button"
                onPress={() => setOpen(false)}
                style={styles.close}>
                <MaterialSymbol ios="xmark" android="close" size={20} color={stitchColors.onSurfaceVariant} />
              </Pressable>
            </View>
            <ScrollView style={styles.optionsScroll} contentContainerStyle={styles.options}>
              {quickAddChoices().map((option) => (
                <Pressable
                  key={option.id}
                  accessibilityRole="button"
                  onPress={() => choose(option)}
                  style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
                  <View style={[styles.optionIcon, option.warm ? styles.optionWarm : styles.optionCool]}>
                    <MaterialSymbol
                      ios={option.ios}
                      android={option.android}
                      size={20}
                      color={option.warm ? stitchColors.secondary : stitchColors.primary}
                    />
                  </View>
                  <Text style={styles.optionLabel}>{option.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <View style={styles.form}>
              <Text style={styles.fieldLabel}>Quick Item Label</Text>
              <View style={styles.fieldRow}>
                <TextInput
                  value={label}
                  onChangeText={setLabel}
                  placeholder="e.g. Fidelity Brokerage, Safety Box #22..."
                  placeholderTextColor={stitchColors.onSurfaceVariant}
                  style={styles.input}
                />
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    const value = label.trim() || 'New item';
                    setLabel('');
                    setOpen(false);
                    onRecord(value);
                  }}
                  style={({ pressed }) => [styles.record, pressed && styles.pressed]}>
                  <Text style={styles.recordLabel}>Record</Text>
                </Pressable>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderRadius: 16,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: 'rgba(239, 238, 234, 0.4)',
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  barCopy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  barIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.secondaryFixed,
  },
  barText: {
    flex: 1,
    minWidth: 0,
  },
  barTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  barDetail: {
    marginTop: 2,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSurfaceVariant,
    opacity: 0.8,
  },
  barButton: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: stitchColors.secondary,
  },
  barPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  barButtonLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: stitchColors.onSecondary,
  },
  pressed: {
    transform: [{ scale: 0.95 }],
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  sheet: {
    maxHeight: '90%',
    padding: 20,
    gap: 16,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: 'rgba(239, 238, 234, 0.5)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(239, 238, 234, 0.6)',
  },
  heading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.secondaryFixed,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  headerDetail: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onSurfaceVariant,
  },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionsScroll: {
    maxHeight: 360,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  option: {
    width: '47%',
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: 'rgba(239, 238, 234, 0.4)',
  },
  optionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionWarm: {
    backgroundColor: stitchColors.secondaryFixed,
  },
  optionCool: {
    backgroundColor: stitchColors.surfaceContainerHigh,
  },
  optionLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
    color: stitchColors.onSurface,
    textAlign: 'center',
  },
  form: {
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(239, 238, 234, 0.6)',
  },
  fieldLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
  fieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: stitchColors.surfaceContainer,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: stitchColors.onSurface,
  },
  record: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: stitchColors.primary,
  },
  recordLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
    color: stitchColors.onPrimary,
  },
});
