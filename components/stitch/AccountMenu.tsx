import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily, stitchOutline } from '@/constants/stitch';
import { ApiError } from '@/lib/api/client';
import * as authApi from '@/lib/auth/api';
import {
  biometricAvailable,
  biometricLabel,
  biometricLoginEnabled,
  disableBiometricLogin,
  enableBiometricLogin,
} from '@/lib/auth/biometric';
import { useAuth } from '@/lib/auth/session';
import { useProfilePhoto } from '@/lib/auth/use-profile-photo';
import { pickPhoto, uploadProfilePhoto } from '@/lib/family/photos';
import { showAlert } from '@/lib/ui/alert';
import type { PickedFile } from '@/lib/documents/types';

type AccountMenuProps = {
  visible: boolean;
  onClose: () => void;
};

export function accountInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function AccountMenu({ visible, onClose }: AccountMenuProps) {
  const insets = useSafeAreaInsets();
  const { replaceUser, signOut, user } = useAuth();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [photo, setPhoto] = useState<PickedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [biometricReady, setBiometricReady] = useState(false);
  const [biometricOn, setBiometricOn] = useState(false);
  const [biometricName, setBiometricName] = useState('biometrics');
  const savedPhoto = useProfilePhoto(user);
  const name = user?.fullName?.trim() || 'Your account';
  const contact = user?.email || user?.mobile || 'Signed in on this device';
  const preview = photo?.uri ?? savedPhoto;

  useEffect(() => {
    if (!visible) return;
    setEditing(false);
    setDeleting(false);
    setConfirmation('');
    setFullName(user?.fullName ?? '');
    setEmail(user?.email ?? '');
    setPhoto(null);
    setBusy(false);
    setError(null);
    void (async () => {
      const [ready, enabled, label] = await Promise.all([biometricAvailable(), biometricLoginEnabled(), biometricLabel()]);
      setBiometricReady(ready);
      setBiometricOn(enabled);
      setBiometricName(label);
    })();
  }, [visible, user?.email, user?.fullName]);

  function confirmSignOut() {
    onClose();
    showAlert('Sign out?', `${name} will need to sign in again to open this family.`, [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  function openFamily() {
    onClose();
    router.push('/family');
  }

  function openLeaveFamily() {
    onClose();
    router.push('/leave-family');
  }

  async function choosePhoto() {
    setError(null);
    try {
      const picked = await pickPhoto();
      if (picked) setPhoto(picked);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not choose a photo.');
    }
  }

  async function toggleBiometric() {
    setBusy(true);
    setError(null);
    try {
      if (biometricOn) {
        await disableBiometricLogin();
        setBiometricOn(false);
      } else {
        await enableBiometricLogin();
        setBiometricOn(true);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not update ${biometricName}.`);
    } finally {
      setBusy(false);
    }
  }

  async function removeAccount() {
    if (confirmation !== 'DELETE' || busy) return;
    setBusy(true);
    setError(null);
    try {
      await authApi.deleteAccount();
      onClose();
      await signOut();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not delete this account.');
      setBusy(false);
    }
  }

  async function saveProfile() {
    const nextName = fullName.trim();
    const nextEmail = email.trim();
    if (!nextName) {
      setError('Enter your name.');
      return;
    }
    if (nextName.length > 200) {
      setError('Name must be 200 characters or fewer.');
      return;
    }
    if (nextEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nextEmail)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!nextEmail && !user?.mobile) {
      setError('Keep an email so you can sign in.');
      return;
    }

    const nameChanged = nextName !== (user?.fullName ?? '');
    const emailChanged = (nextEmail || null) !== (user?.email ?? null);
    if (!photo && !nameChanged && !emailChanged) {
      setEditing(false);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      let updated = user;
      if (photo) {
        updated = (await uploadProfilePhoto(photo)).user;
      }
      if (nameChanged || emailChanged) {
        updated = await authApi.updateProfile({
          ...(nameChanged ? { fullName: nextName } : {}),
          ...(emailChanged ? { email: nextEmail || null } : {}),
        });
      }
      if (updated) replaceUser(updated);
      setPhoto(null);
      setEditing(false);
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not update your profile.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={editing || deleting ? () => { setEditing(false); setDeleting(false); } : onClose}>
      <Pressable style={styles.backdrop} onPress={editing || deleting ? () => { setEditing(false); setDeleting(false); } : onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]} onPress={() => {}}>
          <View style={styles.header}>
            <View style={styles.identity}>
              {editing || deleting ? (
                <Pressable accessibilityLabel="Back to account menu" accessibilityRole="button" onPress={() => { setEditing(false); setDeleting(false); }} style={styles.back}>
                  <MaterialSymbol ios="chevron.left" android="chevron_left" size={22} color={stitchColors.onSurface} />
                </Pressable>
              ) : preview ? (
                <Image accessibilityLabel={`${name} photo`} source={{ uri: preview }} style={styles.photo} />
              ) : (
                <View style={styles.initials}>
                  <Text style={styles.initialsText}>{accountInitials(name)}</Text>
                </View>
              )}
              <View style={styles.titles}>
                <Text style={styles.name}>{deleting ? 'Delete account' : editing ? 'Update profile' : name}</Text>
                <Text style={styles.contact}>{deleting ? 'This signs you out on this device.' : editing ? 'Name, email, and photo. Phone stays registered.' : contact}</Text>
              </View>
            </View>
            <Pressable accessibilityLabel="Close account menu" accessibilityRole="button" onPress={onClose} style={styles.close}>
              <MaterialSymbol ios="xmark" android="close" size={20} color={stitchColors.onSurface} />
            </Pressable>
          </View>
          {deleting ? (
            <View style={styles.body}>
              <Text style={styles.choiceDetail}>Type DELETE to remove {name}. This account cannot be used to sign in again.</Text>
              <TextInput
                accessibilityLabel="Type DELETE to confirm"
                value={confirmation}
                onChangeText={setConfirmation}
                autoCapitalize="characters"
                autoCorrect={false}
                placeholder="DELETE"
                placeholderTextColor={stitchColors.outline}
                style={styles.input}
              />
              {error ? <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              <Pressable accessibilityRole="button" disabled={busy || confirmation !== 'DELETE'} onPress={() => void removeAccount()} style={[styles.save, (busy || confirmation !== 'DELETE') && styles.saveBusy]}>
                <Text style={styles.saveLabel}>{busy ? 'Deleting…' : 'Delete Account'}</Text>
              </Pressable>
            </View>
          ) : editing ? (
            <View style={styles.body}>
              <Pressable accessibilityRole="button" onPress={() => void choosePhoto()} style={styles.photoRow}>
                {preview ? (
                  <Image source={{ uri: preview }} style={styles.photo} />
                ) : (
                  <View style={styles.initials}>
                    <Text style={styles.initialsText}>{accountInitials(fullName || name)}</Text>
                  </View>
                )}
                <View style={styles.choiceText}>
                  <Text style={styles.choiceLabel}>Upload photo</Text>
                  <Text style={styles.choiceDetail}>PNG, JPG, or WEBP, up to 5 MB</Text>
                </View>
              </Pressable>
              <Field label="Name" value={fullName} onChangeText={setFullName} autoCapitalize="words" />
              <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Phone</Text>
                <Text style={styles.locked}>{user?.mobile || 'No phone on this account'}</Text>
              </View>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void saveProfile()} style={[styles.save, busy && styles.saveBusy]}>
                <Text style={styles.saveLabel}>{busy ? 'Saving…' : 'Save profile'}</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.body}>
              <Pressable accessibilityRole="button" onPress={() => setEditing(true)} style={styles.choice}>
                <MaterialSymbol ios="pencil" android="edit" size={20} color={stitchColors.secondary} />
                <View style={styles.choiceText}>
                  <Text style={styles.choiceLabel}>Update profile</Text>
                  <Text style={styles.choiceDetail}>Change your name, email, or phone</Text>
                </View>
              </Pressable>
              {biometricReady ? (
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void toggleBiometric()} style={styles.choice}>
                  <MaterialSymbol ios="faceid" android="fingerprint" size={20} color={stitchColors.secondary} />
                  <View style={styles.choiceText}>
                    <Text style={styles.choiceLabel}>{biometricOn ? `Turn off ${biometricName}` : `Enable ${biometricName}`}</Text>
                    <Text style={styles.choiceDetail}>
                      {biometricOn ? 'Sign in with your password next time' : 'Sign in on this device without typing your password'}
                    </Text>
                  </View>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" onPress={openFamily} style={styles.choice}>
                <MaterialSymbol ios="person.2.fill" android="family_restroom" size={20} color={stitchColors.secondary} />
                <View style={styles.choiceText}>
                  <Text style={styles.choiceLabel}>Family</Text>
                  <Text style={styles.choiceDetail}>People who share this account</Text>
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={openLeaveFamily} style={styles.choice}>
                <MaterialSymbol ios="rectangle.portrait.and.arrow.right" android="logout" size={20} color={stitchColors.secondary} />
                <View style={styles.choiceText}>
                  <Text style={styles.choiceLabel}>Family management</Text>
                  <Text style={styles.choiceDetail}>Transfer ownership or leave family</Text>
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => { setError(null); setConfirmation(''); setDeleting(true); }} style={styles.choice}>
                <MaterialSymbol ios="trash" android="delete" size={20} color={stitchColors.error} />
                <View style={styles.choiceText}>
                  <Text style={[styles.choiceLabel, styles.signOutLabel]}>Delete Account</Text>
                  <Text style={styles.choiceDetail}>Remove this sign-in for good</Text>
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={confirmSignOut} style={styles.choice}>
                <MaterialSymbol ios="rectangle.portrait.and.arrow.right" android="logout" size={20} color={stitchColors.error} />
                <View style={styles.choiceText}>
                  <Text style={[styles.choiceLabel, styles.signOutLabel]}>Sign out</Text>
                  <Text style={styles.choiceDetail}>Leave this device signed out</Text>
                </View>
              </Pressable>
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Field({
  label,
  value,
  onChangeText,
  keyboardType,
  autoCapitalize,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
  autoCapitalize?: 'none' | 'words';
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        style={styles.input}
        placeholderTextColor={stitchColors.outline}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(48, 49, 46, 0.6)',
  },
  sheet: {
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
  identity: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  initials: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.secondaryFixed,
  },
  initialsText: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    fontWeight: '700',
    color: stitchColors.onSecondaryFixed,
  },
  photo: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: stitchOutline(0.3),
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.surfaceContainer,
  },
  titles: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  contact: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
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
    gap: 8,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: stitchOutline(0.3),
  },
  choiceText: {
    flex: 1,
    gap: 2,
  },
  choiceLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  signOutLabel: {
    color: stitchColors.error,
  },
  choiceDetail: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    color: stitchColors.onSurfaceVariant,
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
  input: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: stitchColors.surfaceContainerLow,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: stitchColors.onSurface,
  },
  locked: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: stitchColors.surfaceContainer,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: stitchColors.onSurfaceVariant,
  },
  error: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.error,
  },
  save: {
    marginTop: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.secondary,
  },
  saveBusy: {
    opacity: 0.6,
  },
  saveLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '600',
    color: stitchColors.onSecondary,
  },
});
