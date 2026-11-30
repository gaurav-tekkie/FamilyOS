import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';

export type ContactDraft = {
  contactName: string;
  phone: string;
  email: string;
};

type ContactSheetProps = {
  visible: boolean;
  editing?: boolean;
  initial?: ContactDraft | null;
  busy?: boolean;
  error?: string | null;
  onClose: () => void;
  onSave: (draft: ContactDraft) => void;
};

export function ContactSheet({ visible, editing = false, initial, busy, error, onClose, onSave }: ContactSheetProps) {
  const insets = useSafeAreaInsets();
  const draftKey = `${editing ? 'edit' : 'new'}:${initial?.contactName ?? ''}:${initial?.phone ?? ''}:${initial?.email ?? ''}`;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]} onPress={() => {}}>
          {visible ? (
            <ContactFields key={draftKey} editing={editing} initial={initial} busy={busy} error={error} onSave={onSave} />
          ) : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function ContactFields({
  editing,
  initial,
  busy,
  error,
  onSave,
}: {
  editing: boolean;
  initial?: ContactDraft | null;
  busy?: boolean;
  error?: string | null;
  onSave: (draft: ContactDraft) => void;
}) {
  const [name, setName] = useState(initial?.contactName ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');

  return (
    <>
      <Text style={styles.title}>{editing ? 'Edit emergency contact' : 'Emergency contact'}</Text>
      <TextInput value={name} onChangeText={setName} placeholder="Name" placeholderTextColor={stitchColors.outline} style={styles.input} />
      <TextInput value={phone} onChangeText={setPhone} placeholder="Phone" placeholderTextColor={stitchColors.outline} keyboardType="phone-pad" style={styles.input} />
      <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={stitchColors.outline} autoCapitalize="none" keyboardType="email-address" style={styles.input} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy || !name.trim()}
        onPress={() => onSave({ contactName: name.trim(), phone: phone.trim(), email: email.trim() })}
        style={styles.save}>
        <Text style={styles.saveLabel}>{busy ? 'Saving...' : 'Save contact'}</Text>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(27, 28, 26, 0.4)',
  },
  sheet: {
    gap: 12,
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
  input: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: stitchColors.outlineVariant,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: stitchFontFamily,
    fontSize: 15,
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
