import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { FormSheet } from '@/components/ui/FormSheet';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { MOBILE_MESSAGE, nationalMobile, serviceNumber } from '@/lib/phone/national';

export const CONTACT_TYPES = [
  { id: 'PRIMARY', label: 'Primary' },
  { id: 'SECONDARY', label: 'Secondary' },
  { id: 'DOCTOR', label: 'Doctor' },
  { id: 'HOSPITAL', label: 'Hospital' },
  { id: 'OTHER', label: 'Other' },
] as const;

export type ContactType = (typeof CONTACT_TYPES)[number]['id'];

export type ContactDraft = {
  contactName: string;
  phone: string;
  email: string;
  contactType?: ContactType | '';
  address?: string;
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
  const draftKey = `${editing ? 'edit' : 'new'}:${initial?.contactName ?? ''}:${initial?.phone ?? ''}:${initial?.email ?? ''}:${initial?.contactType ?? ''}:${initial?.address ?? ''}`;

  return (
    <FormSheet visible={visible} onClose={onClose} style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
      <View style={styles.header}>
        <Text style={styles.title}>{editing ? 'Edit emergency contact' : 'Emergency contact'}</Text>
        <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} hitSlop={8} style={styles.close}>
          <MaterialSymbol ios="xmark" android="close" size={22} color={stitchColors.onSurfaceVariant} />
        </Pressable>
      </View>
      {visible ? (
        <ContactFields key={draftKey} initial={initial} busy={busy} error={error} onSave={onSave} />
      ) : null}
    </FormSheet>
  );
}

function ContactFields({
  initial,
  busy,
  error,
  onSave,
}: {
  initial?: ContactDraft | null;
  busy?: boolean;
  error?: string | null;
  onSave: (draft: ContactDraft) => void;
}) {
  const [name, setName] = useState(initial?.contactName ?? '');
  const [phone, setPhone] = useState(initial?.phone ?? '');
  const [email, setEmail] = useState(initial?.email ?? '');
  const [contactType, setContactType] = useState<ContactType>(initial?.contactType || 'OTHER');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const place = contactType === 'DOCTOR' || contactType === 'HOSPITAL';

  return (
    <>
      <TextInput value={name} onChangeText={setName} placeholder="Name" placeholderTextColor={stitchColors.outline} style={styles.input} />
      <View style={styles.types}>
        {CONTACT_TYPES.map((item) => (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityState={{ selected: contactType === item.id }}
            onPress={() => setContactType(item.id)}
            style={[styles.chip, contactType === item.id && styles.chipActive]}>
            <Text style={[styles.chipLabel, contactType === item.id && styles.chipLabelActive]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={phone}
        onChangeText={(value) => {
          setPhone(value);
          setPhoneError(null);
        }}
        placeholder={place ? 'Phone number' : '10-digit mobile number'}
        placeholderTextColor={stitchColors.outline}
        keyboardType="phone-pad"
        maxLength={16}
        style={styles.input}
      />
      <TextInput value={address} onChangeText={setAddress} placeholder="Address or location" placeholderTextColor={stitchColors.outline} style={styles.input} />
      <TextInput value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor={stitchColors.outline} autoCapitalize="none" keyboardType="email-address" style={styles.input} />
      {phoneError || error ? <Text style={styles.error}>{phoneError || error}</Text> : null}
      <Pressable
        accessibilityRole="button"
        disabled={busy || !name.trim()}
        onPress={() => {
          const savedPhone = place ? placePhone(phone) : nationalMobile(phone);
          if (!savedPhone) {
            setPhoneError(place ? 'Enter a phone number for this contact' : MOBILE_MESSAGE);
            return;
          }
          onSave({ contactName: name.trim(), phone: savedPhone, email: email.trim(), contactType, address: address.trim() });
        }}
        style={styles.save}>
        <Text style={styles.saveLabel}>{busy ? 'Saving...' : 'Save contact'}</Text>
      </Pressable>
    </>
  );
}

function placePhone(value: string): string | null {
  return nationalMobile(value) ?? serviceNumber(value) ?? (value.replace(/\D/g, '').length >= 6 ? value.replace(/\D/g, '').slice(0, 15) : null);
}

const styles = StyleSheet.create({
  sheet: {
    gap: 12,
    padding: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: stitchColors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 18,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  close: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  types: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: stitchColors.outlineVariant,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipActive: {
    backgroundColor: stitchColors.primaryContainer,
    borderColor: stitchColors.primaryContainer,
  },
  chipLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  chipLabelActive: {
    color: stitchColors.onPrimary,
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
