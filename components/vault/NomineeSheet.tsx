import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { AssetNominee } from '@/lib/assets/api';

type NomineeSheetProps = {
  visible: boolean;
  assetName: string;
  nominees: AssetNominee[];
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (name: string, share: string, nomineeId: string | null) => Promise<void>;
  onRemove: (nominee: AssetNominee) => void;
};

export function NomineeSheet({ visible, assetName, nominees, busy, error, onClose, onSave, onRemove }: NomineeSheetProps) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [share, setShare] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setName('');
    setShare('');
    setEditingId(null);
    setLocalError(null);
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]} onPress={() => {}}>
          <Text style={styles.title}>Nominees</Text>
          <Text style={styles.detail}>{assetName}</Text>
          {nominees.length === 0 ? <Text style={styles.detail}>No nominees yet</Text> : null}
          {nominees.map((nominee) => (
            <View key={nominee.id} style={styles.row}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setEditingId(nominee.id);
                  setName(nominee.nomineeName ?? '');
                  setShare(nominee.percentageShare == null ? '' : String(nominee.percentageShare));
                }}
                style={styles.nameButton}>
                <Text style={styles.name}>{nominee.nomineeName ?? 'Nominee'}</Text>
                <Text style={styles.detail}>{nominee.percentageShare == null ? 'Share unset' : `${nominee.percentageShare}%`}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => onRemove(nominee)}>
                <Text style={styles.remove}>Remove</Text>
              </Pressable>
            </View>
          ))}
          <TextInput value={name} onChangeText={setName} placeholder="Nominee name" placeholderTextColor={stitchColors.outline} style={styles.input} />
          <TextInput value={share} onChangeText={setShare} placeholder="Share percent" placeholderTextColor={stitchColors.outline} keyboardType="number-pad" style={styles.input} />
          {localError || error ? <Text style={styles.error}>{localError || error}</Text> : null}
          <Pressable
            accessibilityRole="button"
            disabled={busy || !name.trim()}
            onPress={() => {
              const nextShare = share.trim() ? Number(share) : null;
              if (nextShare != null && (Number.isNaN(nextShare) || nextShare < 0 || nextShare > 100)) {
                setLocalError('Enter a share from 0 to 100');
                return;
              }
              const used = nominees
                .filter((nominee) => nominee.id !== editingId)
                .reduce((sum, nominee) => sum + (nominee.percentageShare ?? 0), 0);
              if (nextShare != null && used + nextShare > 100) {
                setLocalError('Nominee shares cannot add up to more than 100%');
                return;
              }
              setLocalError(null);
              void onSave(name.trim(), share.trim(), editingId).then(() => {
                setName('');
                setShare('');
                setEditingId(null);
              }).catch(() => {});
            }}
            style={styles.save}>
            <Text style={styles.saveLabel}>{busy ? 'Saving...' : editingId ? 'Update nominee' : 'Add nominee'}</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(27, 28, 26, 0.4)',
  },
  sheet: {
    gap: 10,
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: stitchColors.surface,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  detail: {
    fontFamily: stitchFontFamily,
    color: stitchColors.onSurfaceVariant,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  nameButton: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontFamily: stitchFontFamily,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  remove: {
    fontFamily: stitchFontFamily,
    color: stitchColors.secondary,
    fontWeight: '700',
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: stitchColors.outlineVariant,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: stitchFontFamily,
    color: stitchColors.onSurface,
  },
  error: {
    fontFamily: stitchFontFamily,
    color: stitchColors.secondary,
  },
  save: {
    alignItems: 'center',
    borderRadius: 999,
    backgroundColor: stitchColors.primaryContainer,
    paddingVertical: 12,
  },
  saveLabel: {
    fontFamily: stitchFontFamily,
    fontWeight: '700',
    color: stitchColors.onPrimary,
  },
});
