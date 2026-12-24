import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { AccessReviewAction } from '@/components/vault/AccessReviewAction';
import { FormSheet } from '@/components/ui/FormSheet';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { captureDocumentPhoto } from '@/lib/documents/capture-photo';
import { type DocumentCategory, type PickedFile } from '@/lib/documents/types';
import { documentChoices } from '@/lib/vault/groups';

export type DocumentDraft = {
  fileName: string;
  documentType: DocumentCategory;
  isSharedWithFamily: boolean;
  expiryDate: string;
  file: PickedFile | null;
};

type DocumentSheetProps = {
  visible: boolean;
  documentType: DocumentCategory;
  initial?: { fileName: string; documentType: DocumentCategory; isSharedWithFamily: boolean; expiryDate?: string | null; lastReviewedAt?: string | null } | null;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (draft: DocumentDraft) => void;
  onReviewAccess?: () => void;
};

export function DocumentSheet({ visible, documentType, initial, busy, error, onClose, onSave, onReviewAccess }: DocumentSheetProps) {
  const insets = useSafeAreaInsets();
  const [fileName, setFileName] = useState('');
  const [category, setCategory] = useState<DocumentCategory>(documentType);
  const [shared, setShared] = useState(false);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [expiryDate, setExpiryDate] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [opened, setOpened] = useState(false);
  const draftKey = [documentType, initial?.fileName ?? '', initial?.documentType ?? '', initial?.isSharedWithFamily ?? '', initial?.expiryDate ?? ''].join(':');
  const [loadedKey, setLoadedKey] = useState(draftKey);

  if (visible && (!opened || loadedKey !== draftKey)) {
    setOpened(true);
    setLoadedKey(draftKey);
    setFileName(initial?.fileName ?? '');
    setCategory(initial?.documentType ?? documentType);
    setShared(initial?.isSharedWithFamily ?? false);
    setExpiryDate(initial?.expiryDate ?? '');
    setFile(null);
    setLocalError(null);
  } else if (!visible && opened) {
    setOpened(false);
  }

  async function pickFile() {
    setLocalError(null);
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: '*/*' });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setFile({
      uri: asset.uri,
      name: asset.name,
      mimeType: asset.mimeType,
      file: asset.file,
    });
    setFileName((current) => current.trim() || asset.name.replace(/\.[^.]+$/, ''));
  }

  async function takePhoto() {
    setLocalError(null);
    try {
      const photo = await captureDocumentPhoto();
      if (!photo) return;
      setFile(photo);
      setFileName((current) => current.trim() || 'Photographed document');
    } catch (cause) {
      setLocalError(cause instanceof Error ? cause.message : 'Could not take a photo');
    }
  }

  return (
    <FormSheet visible={visible} onClose={onClose} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
          <View style={styles.header}>
            <Text style={styles.title}>{initial ? 'Update document' : 'File a document'}</Text>
            <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose}>
              <MaterialSymbol ios="xmark" android="close" size={20} color={stitchColors.onSurfaceVariant} />
            </Pressable>
          </View>
          <ScrollView style={styles.formScroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
            <Text style={styles.label}>Name</Text>
            <TextInput
              value={fileName}
              onChangeText={setFileName}
              placeholder="Passport, home policy, will..."
              placeholderTextColor={stitchColors.onSurfaceVariant}
              style={styles.input}
            />
            <Text style={styles.label}>Category</Text>
            <View style={styles.categories}>
              {documentChoices.map((item) => (
                <Pressable
                  key={item.documentType}
                  accessibilityRole="button"
                  onPress={() => setCategory(item.documentType)}
                  style={[styles.chip, category === item.documentType && styles.chipActive]}>
                  <Text style={[styles.chipLabel, category === item.documentType && styles.chipLabelActive]}>{item.title}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>Expiry date</Text>
            <TextInput
              value={expiryDate}
              onChangeText={setExpiryDate}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={stitchColors.onSurfaceVariant}
              autoCapitalize="none"
              style={styles.input}
            />
            <View style={styles.shareRow}>
              <Text style={styles.label}>Visible to the whole household</Text>
              <Switch value={shared} onValueChange={setShared} />
            </View>
            {initial && !shared && onReviewAccess ? (
              <AccessReviewAction reviewed={Boolean(initial.lastReviewedAt)} busy={busy} onReview={onReviewAccess} />
            ) : null}
            <View style={styles.fileActions}>
              <Pressable accessibilityRole="button" onPress={() => void pickFile()} style={styles.fileButton}>
                <MaterialSymbol ios="paperclip" android="attach_file" size={18} color={stitchColors.secondary} />
                <Text style={styles.fileLabel}>Choose a file</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Take a photo" onPress={() => void takePhoto()} style={styles.fileButton}>
                <MaterialSymbol ios="camera" android="photo_camera" size={18} color={stitchColors.secondary} />
                <Text style={styles.fileLabel}>Take a photo</Text>
              </Pressable>
            </View>
            {file ? <Text style={styles.chosenFile}>{file.name}</Text> : null}
            {localError || error ? <Text style={styles.error}>{localError || error}</Text> : null}
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                const name = fileName.trim();
                if (!name) {
                  setLocalError('Enter a document name');
                  return;
                }
                if (expiryDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate.trim())) {
                  setLocalError('Enter the expiry date as YYYY-MM-DD');
                  return;
                }
                onSave({ fileName: name, documentType: category, isSharedWithFamily: shared, expiryDate: expiryDate.trim(), file });
              }}
              style={({ pressed }) => [styles.save, pressed && styles.pressed, busy && styles.disabled]}>
              <Text style={styles.saveLabel}>{busy ? 'Saving...' : initial ? 'Save changes' : 'Save document'}</Text>
            </Pressable>
          </ScrollView>
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: stitchColors.surface,
    paddingHorizontal: 20,
    paddingTop: 20,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 20,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  formScroll: {
    flex: 1,
    minHeight: 0,
  },
  form: {
    gap: 10,
    paddingBottom: 12,
  },
  label: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    fontWeight: '600',
    color: stitchColors.onSurfaceVariant,
  },
  input: {
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: stitchFontFamily,
    fontSize: 16,
    color: stitchColors.onSurface,
  },
  categories: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: stitchColors.surfaceContainer,
  },
  chipActive: {
    backgroundColor: stitchColors.primaryContainer,
  },
  chipLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  chipLabelActive: {
    color: stitchColors.surface,
  },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fileActions: {
    flexDirection: 'row',
    gap: 8,
  },
  fileButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  chosenFile: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    color: stitchColors.onSurfaceVariant,
  },
  fileLabel: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 14,
    color: stitchColors.onSurface,
  },
  error: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    color: stitchColors.secondary,
  },
  save: {
    borderRadius: 14,
    backgroundColor: stitchColors.secondary,
    alignItems: 'center',
    paddingVertical: 14,
  },
  saveLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '700',
    color: stitchColors.onSecondary,
  },
  pressed: {
    opacity: 0.85,
  },
  disabled: {
    opacity: 0.6,
  },
});
