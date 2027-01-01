import { useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { FormSheet } from '@/components/ui/FormSheet';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { PickedFile } from '@/lib/documents/types';
import { pickPhonebookContact, singleName } from '@/lib/family/phonebook';
import { MOBILE_MESSAGE, nationalMobile } from '@/lib/phone/national';
import { deleteMemberPhoto, pickPhoto } from '@/lib/family/photos';
import {
  ACCESS_OPTIONS,
  RELATIONSHIP_LABELS,
  emptyMemberForm,
  needsGuardian,
  type MemberFormValues,
} from '@/lib/family/member-form';

type GuardianChoice = {
  id: string;
  name: string;
};

type AddMemberSheetProps = {
  visible: boolean;
  initial?: MemberFormValues;
  guardians?: GuardianChoice[];
  executors?: GuardianChoice[];
  executorRequired?: boolean;
  busy?: boolean;
  error?: string | null;
  memberId?: string | null;
  existingPhotoUri?: string | null;
  hasSavedPhoto?: boolean;
  onClose: () => void;
  onSave: (values: MemberFormValues) => void;
  onPickPhonebook?: () => void;
  onPhotoRemoved?: (memberId: string) => void;
};

export function AddMemberSheet(props: AddMemberSheetProps) {
  const seed = props.initial ?? emptyMemberForm();
  const draftKey = props.visible
    ? [props.memberId ?? '', seed.fullName, seed.phone, seed.email, seed.relationshipLabel, seed.dob, seed.access, seed.guardianId ?? '', seed.executorId ?? ''].join('|')
    : 'closed';
  return <AddMemberForm key={draftKey} {...props} />;
}

function AddMemberForm({ visible, initial, guardians = [], executors = [], executorRequired = false, busy, error, memberId, existingPhotoUri, hasSavedPhoto = false, onClose, onSave, onPickPhonebook, onPhotoRemoved }: AddMemberSheetProps) {
  const insets = useSafeAreaInsets();
  const seed = initial ?? emptyMemberForm();
  const [name, setName] = useState(seed.fullName);
  const [relationship, setRelationship] = useState<string>(seed.relationshipLabel);
  const [relationshipsOpen, setRelationshipsOpen] = useState(false);
  const [phone, setPhone] = useState(seed.phone);
  const [email, setEmail] = useState(seed.email);
  const [dob, setDob] = useState(seed.dob);
  const [access, setAccess] = useState<string>(seed.access);
  const [guardianId, setGuardianId] = useState<string | null>(seed.guardianId);
  const [guardiansOpen, setGuardiansOpen] = useState(false);
  const [guardianError, setGuardianError] = useState<string | null>(null);
  const [executorId, setExecutorId] = useState<string | null>(seed.executorId);
  const [executorsOpen, setExecutorsOpen] = useState(false);
  const [executorError, setExecutorError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<PickedFile | null>(seed.photo);
  const [savedPhotoUri, setSavedPhotoUri] = useState<string | null>(existingPhotoUri ?? null);
  const [savedPhoto, setSavedPhoto] = useState(Boolean(hasSavedPhoto || existingPhotoUri));
  const [photoError, setPhotoError] = useState<string | null>(null);
  const previewUri = photo?.uri ?? savedPhotoUri;
  const canRemovePhoto = Boolean(previewUri || savedPhoto);
  const [phonebookError, setPhonebookError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const appointGuardian = needsGuardian({ relationshipLabel: relationship, dob, access });
  const guardianName = guardians.find((guardian) => guardian.id === guardianId)?.name;
  const executorChoices = appointGuardian ? executors : [{ id: 'self', name: name.trim() || 'This member' }, ...executors];
  const executorName = executorChoices.find((executor) => executor.id === executorId)?.name;

  async function chooseFromPhonebook() {
    if (onPickPhonebook) {
      onPickPhonebook();
      return;
    }
    setPhonebookError(null);
    try {
      const picked = await pickPhonebookContact();
      if (!picked) return;
      if (picked.contactName && picked.contactName !== 'Contact') setName(singleName(picked.contactName));
      if (picked.phone) setPhone(picked.phone);
      if (picked.email) setEmail(picked.email);
      if (!picked.phone && picked.contactName === 'Contact') setPhonebookError('Could not read that contact. Allow contacts access and try again.');
    } catch (cause) {
      setPhonebookError(cause instanceof Error ? cause.message : 'Could not open the phonebook');
    }
  }

  async function choosePhoto() {
    setPhotoError(null);
    try {
      const picked = await pickPhoto();
      if (picked) setPhoto(picked);
    } catch (cause) {
      setPhotoError(cause instanceof Error ? cause.message : 'Could not choose a photo');
    }
  }

  async function removePhoto() {
    setPhotoError(null);
    if (photo) {
      setPhoto(null);
      return;
    }
    if (!memberId || !savedPhoto) return;
    try {
      await deleteMemberPhoto(memberId);
      setSavedPhotoUri(null);
      setSavedPhoto(false);
      onPhotoRemoved?.(memberId);
    } catch (cause) {
      setPhotoError(cause instanceof Error ? cause.message : 'Could not remove this photo');
    }
  }

  function close() {
    onClose();
  }

  return (
    <FormSheet visible={visible} onClose={close} style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerText}>
              <View style={styles.titleRow}>
                <MaterialSymbol ios="person.crop.circle.badge.plus" android="person_add" size={20} color={stitchColors.secondary} />
                <Text style={styles.title}>Add Family Member</Text>
              </View>
              <Text style={styles.subtitle}>Invite or register a household profile</Text>
              <Pressable accessibilityRole="button" onPress={() => void chooseFromPhonebook()} style={styles.phonebook}>
                <MaterialSymbol ios="person.crop.circle.badge.plus" android="person_add" size={18} color={stitchColors.secondary} />
                <Text style={styles.phonebookLabel}>Choose from phonebook</Text>
              </Pressable>
              {phonebookError ? <Text style={styles.photoNote}>{phonebookError}</Text> : null}
            </View>
            <Pressable accessibilityLabel="Close modal" accessibilityRole="button" onPress={close} style={styles.close}>
              <MaterialSymbol ios="xmark" android="close" size={20} color={stitchColors.onSurfaceVariant} />
            </Pressable>
          </View>
          <ScrollView style={styles.formScroll} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.photoRow}>
              <Pressable accessibilityRole="button" onPress={() => void choosePhoto()} style={styles.photo}>
                {previewUri ? (
                  <Image source={{ uri: previewUri }} style={styles.photoImage} />
                ) : (
                  <MaterialSymbol ios="person" android="person" size={32} color={stitchColors.outline} />
                )}
                <View style={styles.camera}>
                  <MaterialSymbol ios="camera" android="photo_camera" size={16} color={stitchColors.onPrimary} />
                </View>
              </Pressable>
              <View style={styles.photoCopy}>
                <Pressable accessibilityRole="button" onPress={() => void choosePhoto()} style={styles.choose}>
                  <MaterialSymbol ios="camera" android="add_a_photo" size={16} color={stitchColors.secondary} />
                  <Text style={styles.chooseLabel}>{canRemovePhoto ? 'Change photo' : 'Choose Photo'}</Text>
                </Pressable>
                {canRemovePhoto ? (
                  <Pressable accessibilityRole="button" onPress={() => void removePhoto()}>
                    <Text style={styles.photoNote}>Remove photo</Text>
                  </Pressable>
                ) : null}
                <Text style={styles.photoHint}>PNG, JPG or WEBP up to 5MB</Text>
                <Text style={styles.photoNote}>Visible to household & verified trustees</Text>
                {photoError ? <Text style={styles.photoNote}>{photoError}</Text> : null}
              </View>
            </View>
            <Field label="Full Name" required>
              <View style={styles.inputWrap}>
                <MaterialSymbol ios="person" android="person" size={18} color={stitchColors.outline} />
                <TextInput
                  value={name}
                  onChangeText={setName}
                  placeholder="e.g. Clara Gera"
                  placeholderTextColor={stitchColors.onSurfaceVariant}
                  style={styles.input}
                />
              </View>
            </Field>
            <Field label="Relationship" required>
              <Pressable style={styles.inputWrap} onPress={() => setRelationshipsOpen((open) => !open)}>
                <MaterialSymbol ios="person.2" android="family_restroom" size={18} color={stitchColors.outline} />
                <Text style={styles.selectValue}>{relationship}</Text>
                <MaterialSymbol ios="chevron.down" android="expand_more" size={18} color={stitchColors.outline} />
              </Pressable>
              {relationshipsOpen ? (
                <View style={styles.options}>
                  {RELATIONSHIP_LABELS.map((option) => (
                    <Pressable
                      key={option}
                      onPress={() => {
                        setRelationship(option);
                        setRelationshipsOpen(false);
                      }}
                      style={styles.option}>
                      <Text style={styles.optionLabel}>{option}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </Field>
            <Field label="Phone Number">
              <View style={styles.inputWrap}>
                <MaterialSymbol ios="phone.fill" android="call" size={18} color={stitchColors.outline} />
                <TextInput
                  value={phone}
                  onChangeText={(value) => {
                    setPhone(value);
                    setPhoneError(null);
                  }}
                  placeholder="10-digit mobile number"
                  placeholderTextColor={stitchColors.onSurfaceVariant}
                  keyboardType="phone-pad"
                  maxLength={16}
                  style={styles.input}
                />
              </View>
              {phoneError ? <Text style={styles.error}>{phoneError}</Text> : null}
            </Field>
            <Field label="Email Address">
              <View style={styles.inputWrap}>
                <MaterialSymbol ios="envelope" android="mail" size={18} color={stitchColors.outline} />
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="name@family.com"
                  placeholderTextColor={stitchColors.onSurfaceVariant}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={styles.input}
                />
              </View>
            </Field>
            <Field label="Date of Birth">
              <View style={styles.inputWrap}>
                <MaterialSymbol ios="birthday.cake" android="cake" size={18} color={stitchColors.outline} />
                <TextInput
                  value={dob}
                  onChangeText={setDob}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={stitchColors.onSurfaceVariant}
                  style={styles.input}
                />
              </View>
            </Field>
            <Text style={styles.accessLabel}>
              Assign Access Level <Text style={styles.required}>*</Text>
            </Text>
            {ACCESS_OPTIONS.map((item) => {
              const selected = item.value === access;
              return (
                <Pressable
                  key={item.value}
                  onPress={() => {
                    setAccess(item.value);
                    if (item.value !== 'Designated Trustee') setExecutorId((current) => (current === 'self' ? null : current));
                  }}
                  style={[styles.access, selected && styles.accessSelected]}>
                  <View style={[styles.radio, selected && styles.radioSelected]} />
                  <View style={styles.accessCopy}>
                    <Text style={styles.accessTitle}>{item.value}</Text>
                    <Text style={styles.accessDetail}>{item.detail}</Text>
                  </View>
                </Pressable>
              );
            })}
            {appointGuardian ? (
              <Field label="Guardian" required={guardians.length > 0}>
                <Pressable style={styles.inputWrap} onPress={() => guardians.length > 0 && setGuardiansOpen((open) => !open)}>
                  <MaterialSymbol ios="person.crop.circle.badge.checkmark" android="shield_person" size={18} color={stitchColors.outline} />
                  <Text style={styles.selectValue}>{guardianName ?? 'Select a guardian'}</Text>
                  <MaterialSymbol ios="chevron.down" android="expand_more" size={18} color={stitchColors.outline} />
                </Pressable>
                {guardiansOpen ? (
                  <View style={styles.options}>
                    {guardians.map((guardian) => (
                      <Pressable
                        key={guardian.id}
                        onPress={() => {
                          setGuardianId(guardian.id);
                          setGuardianError(null);
                          setGuardiansOpen(false);
                        }}
                        style={styles.option}>
                        <Text style={styles.optionLabel}>{guardian.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                <Text style={styles.photoNote}>
                  {guardians.length > 0 ? 'This adult is appointed to look after this minor.' : 'Add an adult family member first, then come back and appoint them.'}
                </Text>
                {guardianError ? <Text style={styles.error}>{guardianError}</Text> : null}
              </Field>
            ) : null}
            <Field label="Executor" required={executorRequired && executorChoices.length > 0}>
              <Pressable style={styles.inputWrap} onPress={() => executorChoices.length > 0 && setExecutorsOpen((open) => !open)}>
                <MaterialSymbol ios="key" android="key" size={18} color={stitchColors.outline} />
                <Text style={styles.selectValue}>{executorName ?? 'Optional'}</Text>
                <MaterialSymbol ios="chevron.down" android="expand_more" size={18} color={stitchColors.outline} />
              </Pressable>
              {executorsOpen ? (
                <View style={styles.options}>
                  {executorChoices.map((executor) => (
                    <Pressable
                      key={executor.id}
                      onPress={() => {
                        setExecutorId(executor.id);
                        setExecutorError(null);
                        setExecutorsOpen(false);
                      }}
                      style={styles.option}>
                      <Text style={styles.optionLabel}>{executor.name}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
              <Text style={styles.photoNote}>
                {executorChoices.length > 0 ? 'Optional. Choose this later if you want someone to carry out family instructions.' : 'You can appoint an executor later.'}
              </Text>
              {executorError ? <Text style={styles.error}>{executorError}</Text> : null}
            </Field>
          </ScrollView>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) }]}>
            <Pressable accessibilityRole="button" onPress={close} style={styles.cancel}>
              <Text style={styles.cancelLabel}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                if (!name.trim() || busy) return;
                if (phone.trim() && !nationalMobile(phone)) {
                  setPhoneError(MOBILE_MESSAGE);
                  return;
                }
                if (appointGuardian && guardians.length > 0 && !guardianId) {
                  setGuardianError('Choose a guardian for this minor');
                  return;
                }
                const chosenExecutor = executorChoices.some((executor) => executor.id === executorId) ? executorId : null;
                if (executorRequired && executorChoices.length > 0 && !chosenExecutor) {
                  setExecutorError('Choose an executor');
                  return;
                }
                onSave({ fullName: name, relationshipLabel: relationship, phone, email, dob, access, guardianId: appointGuardian ? guardianId : null, executorId: chosenExecutor, photo });
              }}
              style={({ pressed }) => [styles.save, pressed && styles.pressed]}>
              <MaterialSymbol ios="checkmark" android="check" size={18} color={stitchColors.onPrimary} />
              <Text style={styles.saveLabel}>Save & Invite Member</Text>
            </Pressable>
          </View>
    </FormSheet>
  );
}

function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>
        {label}
        {required ? <Text style={styles.required}> *</Text> : null}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: stitchColors.surfaceContainerLowest,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: stitchColors.surfaceContainerHighest,
  },
  headerText: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  subtitle: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSurfaceVariant,
  },
  phonebook: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 6,
  },
  phonebookLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: stitchColors.secondary,
  },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formScroll: {
    flex: 1,
    minHeight: 0,
  },
  form: {
    padding: 16,
    gap: 14,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: stitchColors.surfaceContainerHighest,
  },
  photo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.surfaceContainerHigh,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: stitchColors.outlineVariant,
    overflow: 'hidden',
  },
  photoImage: {
    width: 64,
    height: 64,
  },
  camera: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.primary,
  },
  photoCopy: {
    flex: 1,
  },
  choose: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  chooseLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
    color: stitchColors.secondary,
  },
  photoHint: {
    marginTop: 2,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSurfaceVariant,
  },
  photoNote: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    color: stitchColors.outline,
  },
  field: {
    gap: 4,
  },
  fieldLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '500',
    color: stitchColors.onSurface,
  },
  required: {
    color: stitchColors.secondary,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: stitchColors.surfaceContainerLow,
  },
  input: {
    flex: 1,
    padding: 0,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: stitchColors.onSurface,
  },
  selectValue: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: stitchColors.onSurface,
  },
  options: {
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: stitchColors.surfaceContainerLow,
  },
  option: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  optionLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: stitchColors.onSurface,
  },
  accessLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '500',
    color: stitchColors.onSurface,
  },
  access: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  accessSelected: {
    borderColor: stitchColors.secondaryContainer,
    backgroundColor: 'rgba(253, 131, 103, 0.15)',
  },
  radio: {
    width: 16,
    height: 16,
    marginTop: 2,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: stitchColors.outline,
  },
  radioSelected: {
    borderColor: stitchColors.secondary,
    backgroundColor: stitchColors.secondary,
  },
  accessCopy: {
    flex: 1,
  },
  accessTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  accessDetail: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSurfaceVariant,
  },
  footer: {
    flexDirection: 'row',
    gap: 8,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: stitchColors.surfaceContainerHighest,
    backgroundColor: stitchColors.surfaceContainerLowest,
  },
  cancel: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    backgroundColor: stitchColors.surfaceContainer,
  },
  cancelLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '500',
    color: stitchColors.onSurface,
  },
  save: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: stitchColors.primary,
  },
  error: {
    paddingHorizontal: 16,
    paddingTop: 8,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.error,
  },
  saveLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
    color: stitchColors.onPrimary,
  },
  pressed: {
    transform: [{ scale: 0.98 }],
  },
});
