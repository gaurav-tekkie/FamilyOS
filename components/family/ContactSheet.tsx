import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormSheet } from '@/components/ui/FormSheet';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { MOBILE_MESSAGE, nationalMobile } from '@/lib/phone/national';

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
    <FormSheet visible={visible} onClose={onClose} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
      {visible ? (
        <ContactFields key={draftKey} editing={editing} initial={initial} busy={busy} error={error} onSave={onSave} />
      ) : null}
    </FormSheet>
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
  const [phoneError, setPhoneError] = useState<string | null>(null);

  return (
    <>
      <Text style={styles.title}>{editing ? 'Edit emergency contact' : 'Emergency contact'}</Text>
      <TextInput value={name} onChangeText={setName} placeholder="Name" placeholderTextColor={stitchColors.outline} style={styles.input} />
      <TextInput
        value={phone}
        onChangeText={(value) => {
          setPhone(value);
          setPhoneError(null);
        }}
        placeholder="10-digit mobile number"
        placeholderTextColor={stitchColors.outline}
        keyboardType="phone-pad"
        maxLength={16}
        style={styles.input}
      />
      <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={stitchColors.outline} autoCapitalize="none" keyboardType="email-address" style={styles.input} />
      {phoneError || error ? <Text style={styles.error}>{phoneError || error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy || !name.trim()}
        onPress={() => {
          const mobile = nationalMobile(phone);
          if (!mobile) {
            setPhoneError(MOBILE_MESSAGE);
            return;
          }
          onSave({ contactName: name.trim(), phone: mobile, email: email.trim() });
        }}
        style={styles.save}>
        <Text style={styles.saveLabel}>{busy ? 'Saving...' : 'Save contact'}</Text>
      </Pressable>
    </>
  );
}

const styles = StyleSheet.create({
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
