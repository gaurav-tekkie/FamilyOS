import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { AccessReviewAction } from '@/components/vault/AccessReviewAction';
import { FormSheet } from '@/components/ui/FormSheet';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { assetTypes, type AssetType } from '@/lib/assets/types';
import { captureDocumentPhoto } from '@/lib/documents/capture-photo';
import type { PickedFile } from '@/lib/documents/types';

const NOMINEE_TYPES = new Set<AssetType>(['BANK_ACCOUNT', 'INVESTMENT', 'INSURANCE', 'LOAN', 'PROPERTY', 'GOLD']);
const RENEWAL_TYPES = new Set<AssetType>(['BANK_ACCOUNT', 'INVESTMENT', 'INSURANCE', 'LOAN', 'PROPERTY']);
const MATURITY_TYPES = new Set<AssetType>(['BANK_ACCOUNT', 'INVESTMENT', 'LOAN', 'PROPERTY', 'GOLD']);

export type AssetDraft = {
  assetName: string;
  assetType: AssetType;
  institutionName: string;
  estimatedValue: string;
  familyAccessible: boolean;
  file: PickedFile | null;
  nomineeName?: string;
  nomineeShare?: string;
  renewalDate?: string;
  maturityDate?: string;
  policyNumber?: string;
  helpline?: string;
};

type AssetSheetProps = {
  visible: boolean;
  assetType: AssetType;
  initial?: (Omit<AssetDraft, 'file'> & { lastReviewedAt?: string | null }) | null;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (draft: AssetDraft) => void;
  onReviewAccess?: () => void;
};

export function AssetSheet({ visible, assetType, initial, busy, error, onClose, onSave, onReviewAccess }: AssetSheetProps) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetType>(assetType);
  const [institution, setInstitution] = useState('');
  const [value, setValue] = useState('');
  const [shared, setShared] = useState(false);
  const [file, setFile] = useState<PickedFile | null>(null);
  const [nomineeName, setNomineeName] = useState('');
  const [nomineeShare, setNomineeShare] = useState('');
  const [renewalDate, setRenewalDate] = useState('');
  const [maturityDate, setMaturityDate] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [helpline, setHelpline] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const asksForNominee = NOMINEE_TYPES.has(category);
  const asksForRenewal = RENEWAL_TYPES.has(category);
  const asksForMaturity = MATURITY_TYPES.has(category);
  const asksForInsurance = category === 'INSURANCE';
  const [opened, setOpened] = useState(false);
  const draftKey = [
    assetType,
    initial?.assetName ?? '',
    initial?.assetType ?? '',
    initial?.institutionName ?? '',
    initial?.estimatedValue ?? '',
    initial?.familyAccessible ?? '',
    initial?.nomineeName ?? '',
    initial?.nomineeShare ?? '',
    initial?.renewalDate ?? '',
    initial?.maturityDate ?? '',
    initial?.policyNumber ?? '',
    initial?.helpline ?? '',
  ].join(':');
  const [loadedKey, setLoadedKey] = useState(draftKey);

  if (visible && (!opened || loadedKey !== draftKey)) {
    setOpened(true);
    setLoadedKey(draftKey);
    setName(initial?.assetName ?? '');
    setCategory(initial?.assetType ?? assetType);
    setInstitution(initial?.institutionName ?? '');
    setValue(initial?.estimatedValue ?? '');
    setShared(initial?.familyAccessible ?? false);
    setFile(null);
    setNomineeName(initial?.nomineeName ?? '');
    setNomineeShare(initial?.nomineeShare ?? '');
    setRenewalDate(initial?.renewalDate ?? '');
    setMaturityDate(initial?.maturityDate ?? '');
    setPolicyNumber(initial?.policyNumber ?? '');
    setHelpline(initial?.helpline ?? '');
    setLocalError(null);
  } else if (!visible && opened) {
    setOpened(false);
  }

  async function pickFile() {
    setLocalError(null);
    const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, type: '*/*' });
    if (result.canceled || !result.assets[0]) return;
    const picked = result.assets[0];
    setFile({
      uri: picked.uri,
      name: picked.name,
      mimeType: picked.mimeType,
      file: picked.file,
    });
  }

  async function takePhoto() {
    setLocalError(null);
    try {
      const photo = await captureDocumentPhoto();
      if (photo) setFile(photo);
    } catch (cause) {
      setLocalError(cause instanceof Error ? cause.message : 'Could not take a photo');
    }
  }

  return (
    <FormSheet visible={visible} onClose={onClose} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
          <View style={styles.header}>
            <Text style={styles.title}>{initial ? 'Update record' : 'Record an asset'}</Text>
            <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose}>
              <MaterialSymbol ios="xmark" android="close" size={20} color={stitchColors.onSurfaceVariant} />
            </Pressable>
          </View>
          <ScrollView style={styles.formScroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator>
            <Text style={styles.label}>Name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Savings account, home, gold locker..."
              placeholderTextColor={stitchColors.onSurfaceVariant}
              style={styles.input}
            />
            <Text style={styles.label}>Type</Text>
            <View style={styles.categories}>
              {assetTypes.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  onPress={() => setCategory(item)}
                  style={[styles.chip, category === item && styles.chipActive]}>
                  <Text style={[styles.chipLabel, category === item && styles.chipLabelActive]}>{item.replace(/_/g, ' ')}</Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>Institution</Text>
            <TextInput
              value={institution}
              onChangeText={setInstitution}
              placeholder="Bank, insurer, or registrar"
              placeholderTextColor={stitchColors.onSurfaceVariant}
              style={styles.input}
            />
            <Text style={styles.label}>Estimated value</Text>
            <TextInput
              value={value}
              onChangeText={setValue}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor={stitchColors.onSurfaceVariant}
              style={styles.input}
            />
            <View style={styles.shareRow}>
              <Text style={styles.label}>Family can access</Text>
              <Switch value={shared} onValueChange={setShared} />
            </View>
            {initial && !shared && onReviewAccess ? (
              <AccessReviewAction reviewed={Boolean(initial.lastReviewedAt)} busy={busy} onReview={onReviewAccess} />
            ) : null}
            {asksForInsurance ? (
              <>
                <Text style={styles.label}>Policy number</Text>
                <TextInput
                  value={policyNumber}
                  onChangeText={setPolicyNumber}
                  placeholder="Policy number"
                  placeholderTextColor={stitchColors.onSurfaceVariant}
                  autoCapitalize="characters"
                  style={styles.input}
                />
                <Text style={styles.label}>Helpline number</Text>
                <TextInput
                  value={helpline}
                  onChangeText={setHelpline}
                  placeholder="Customer care number"
                  placeholderTextColor={stitchColors.onSurfaceVariant}
                  keyboardType="phone-pad"
                  style={styles.input}
                />
              </>
            ) : null}
            {asksForRenewal ? (
              <>
                <Text style={styles.label}>Renewal date</Text>
                <TextInput
                  value={renewalDate}
                  onChangeText={setRenewalDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={stitchColors.onSurfaceVariant}
                  autoCapitalize="none"
                  style={styles.input}
                />
              </>
            ) : null}
            {asksForMaturity ? (
              <>
                <Text style={styles.label}>Maturity date</Text>
                <TextInput
                  value={maturityDate}
                  onChangeText={setMaturityDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={stitchColors.onSurfaceVariant}
                  autoCapitalize="none"
                  style={styles.input}
                />
              </>
            ) : null}
            {asksForNominee ? (
              <>
                <Text style={styles.label}>Nominee</Text>
                <TextInput
                  value={nomineeName}
                  onChangeText={setNomineeName}
                  placeholder="Nominee name"
                  placeholderTextColor={stitchColors.onSurfaceVariant}
                  style={styles.input}
                />
                <TextInput
                  value={nomineeShare}
                  onChangeText={setNomineeShare}
                  placeholder="Share percent"
                  placeholderTextColor={stitchColors.onSurfaceVariant}
                  keyboardType="number-pad"
                  style={styles.input}
                />
              </>
            ) : null}
            <View style={styles.fileActions}>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void pickFile()} style={styles.fileButton}>
                <MaterialSymbol ios="paperclip" android="attach_file" size={18} color={stitchColors.secondary} />
                <Text style={styles.fileLabel}>Choose a file</Text>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Take a photo" disabled={busy} onPress={() => void takePhoto()} style={styles.fileButton}>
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
                const assetName = name.trim();
                if (!assetName) {
                  setLocalError('Enter an asset name');
                  return;
                }
                if (value.trim() && Number.isNaN(Number(value))) {
                  setLocalError('Enter a value as a number');
                  return;
                }
                if (nomineeShare.trim() && (Number.isNaN(Number(nomineeShare)) || Number(nomineeShare) < 0 || Number(nomineeShare) > 100)) {
                  setLocalError('Enter a nominee share from 0 to 100');
                  return;
                }
                if ((asksForRenewal && renewalDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(renewalDate.trim())) || (asksForMaturity && maturityDate.trim() && !/^\d{4}-\d{2}-\d{2}$/.test(maturityDate.trim()))) {
                  setLocalError('Enter dates as YYYY-MM-DD');
                  return;
                }
                onSave({
                  assetName,
                  assetType: category,
                  institutionName: institution.trim(),
                  estimatedValue: value.trim(),
                  familyAccessible: shared,
                  file,
                  nomineeName: asksForNominee ? nomineeName.trim() : '',
                  nomineeShare: asksForNominee ? nomineeShare.trim() : '',
                  renewalDate: asksForRenewal ? renewalDate.trim() : '',
                  maturityDate: asksForMaturity ? maturityDate.trim() : '',
                  policyNumber: asksForInsurance ? policyNumber.trim() : '',
                  helpline: asksForInsurance ? helpline.trim() : '',
                });
              }}
              style={({ pressed }) => [styles.save, pressed && styles.pressed, busy && styles.disabled]}>
              <Text style={styles.saveLabel}>{busy ? 'Saving...' : initial ? 'Save changes' : 'Save asset'}</Text>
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
