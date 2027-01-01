import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { flow } from '@/constants/flow';
import { stitchFontFamily } from '@/constants/stitch';
import { ApiError } from '@/lib/api/client';
import * as authApi from '@/lib/auth/api';
import { simulationStatus } from '@/lib/legacy/simulation';
import {
  biometricAvailable,
  biometricLabel,
  biometricLoginEnabled,
  disableBiometricLogin,
  disableBiometricLoginOnAllDevices,
  enableBiometricLogin,
} from '@/lib/auth/biometric';
import { useAuth } from '@/lib/auth/session';
import { useProfilePhoto } from '@/lib/auth/use-profile-photo';
import { deleteProfilePhoto, pickPhoto, uploadProfilePhoto } from '@/lib/family/photos';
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
  const [signingOut, setSigningOut] = useState(false);
  const [confirmation, setConfirmation] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [photo, setPhoto] = useState<PickedFile | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [biometricReady, setBiometricReady] = useState(false);
  const [biometricOn, setBiometricOn] = useState(false);
  const [biometricName, setBiometricName] = useState('biometrics');
  const [simulationReady, setSimulationReady] = useState(false);
  const savedPhoto = useProfilePhoto(user);
  const name = user?.fullName?.trim() || 'Your account';
  const contact = user?.email || user?.mobile || 'Signed in on this device';
  const preview = photo?.uri ?? savedPhoto;
  const [opened, setOpened] = useState(false);

  if (visible && !opened) {
    setOpened(true);
    setEditing(false);
    setDeleting(false);
    setSigningOut(false);
    setConfirmation('');
    setFullName(user?.fullName ?? '');
    setEmail(user?.email ?? '');
    setPassword('');
    setPhoto(null);
    setBusy(false);
    setError(null);
  } else if (!visible && opened) {
    setOpened(false);
  }

  useEffect(() => {
    if (!visible) return;
    void (async () => {
      const [ready, enabled, label] = await Promise.all([biometricAvailable(), biometricLoginEnabled(), biometricLabel()]);
      setBiometricReady(ready);
      setBiometricOn(enabled);
      setBiometricName(label);
    })();
    if (!__DEV__) return;
    void simulationStatus()
      .then((status) => setSimulationReady(Boolean(status.enabled && (status.authorized || status.canCreate))))
      .catch(() => setSimulationReady(false));
  }, [visible]);

  function confirmSignOut() {
    setError(null);
    setSigningOut(true);
  }

  function closeNested() {
    setEditing(false);
    setDeleting(false);
    setSigningOut(false);
    setConfirmation('');
    setError(null);
  }

  async function finishSignOut() {
    if (busy) return;
    setBusy(true);
    try {
      onClose();
      await signOut();
    } finally {
      setBusy(false);
    }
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

  async function removePhoto() {
    setError(null);
    if (photo) {
      setPhoto(null);
      return;
    }
    if (!user?.photoUrl) return;
    setBusy(true);
    try {
      await deleteProfilePhoto();
      replaceUser(await authApi.currentUser());
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not remove this photo.');
    } finally {
      setBusy(false);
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

  async function turnOffBiometricEverywhere() {
    setBusy(true);
    setError(null);
    try {
      await disableBiometricLoginOnAllDevices();
      setBiometricOn(false);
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
    if (emailChanged && !password) {
      setError('Enter your password to change this email.');
      return;
    }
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
          ...(emailChanged ? { email: nextEmail || null, password } : {}),
        });
      }
      if (updated) replaceUser(updated);
      setPhoto(null);
      setPassword('');
      setEditing(false);
      if (emailChanged && updated?.email && !updated.emailVerifiedAt) {
        onClose();
        router.push('/verify-email');
      }
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not update your profile.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={editing || deleting || signingOut ? closeNested : onClose}>
      <Pressable style={styles.backdrop} onPress={editing || deleting || signingOut ? closeNested : onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]} onPress={() => {}}>
          <View style={styles.header}>
            <View style={styles.identity}>
              {editing || deleting || signingOut ? (
                <Pressable accessibilityLabel="Back to account menu" accessibilityRole="button" onPress={closeNested} style={styles.back}>
                  <MaterialSymbol ios="chevron.left" android="chevron_left" size={22} color={flow.ink} />
                </Pressable>
              ) : preview ? (
                <Image accessibilityLabel={`${name} photo`} source={{ uri: preview }} style={styles.photo} />
              ) : (
                <View style={styles.initials}>
                  <Text style={styles.initialsText}>{accountInitials(name)}</Text>
                </View>
              )}
              <View style={styles.titles}>
                <Text style={styles.name}>{signingOut ? 'Sign out' : deleting ? 'Delete account' : editing ? 'Update profile' : name}</Text>
                <Text style={styles.contact}>{signingOut ? 'You can sign in again on this device.' : deleting ? 'This signs you out on this device.' : editing ? 'Name, email, and photo. Phone stays registered.' : contact}</Text>
              </View>
            </View>
            <Pressable accessibilityLabel="Close account menu" accessibilityRole="button" onPress={onClose} style={styles.close}>
              <MaterialSymbol ios="xmark" android="close" size={20} color={flow.ink} />
            </Pressable>
          </View>
          {signingOut ? (
            <View style={styles.body}>
              <View style={styles.noticeCard}>
                <View style={[styles.choiceIcon, styles.choiceIconDanger]}>
                  <MaterialSymbol ios="rectangle.portrait.and.arrow.right" android="logout" size={20} color="#BA1A1A" />
                </View>
                <Text style={styles.noticeText}>{name} will need to sign in again to open this family.</Text>
              </View>
              {error ? <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void finishSignOut()} style={[styles.danger, busy && styles.saveBusy]}>
                <Text style={styles.saveLabel}>{busy ? 'Signing out…' : 'Sign out'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy} onPress={closeNested} style={styles.cancel}>
                <Text style={styles.cancelLabel}>Stay signed in</Text>
              </Pressable>
            </View>
          ) : deleting ? (
            <View style={styles.body}>
              <View style={styles.noticeCard}>
                <View style={[styles.choiceIcon, styles.choiceIconDanger]}>
                  <MaterialSymbol ios="trash" android="delete" size={20} color="#BA1A1A" />
                </View>
                <Text style={styles.noticeText}>Type DELETE to remove {name}. This account cannot be used to sign in again.</Text>
              </View>
              <TextInput
                accessibilityLabel="Type DELETE to confirm"
                value={confirmation}
                onChangeText={setConfirmation}
                autoCapitalize="characters"
                autoCorrect={false}
                placeholder="DELETE"
                placeholderTextColor={flow.muted}
                style={styles.input}
              />
              {error ? <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              <Pressable accessibilityRole="button" disabled={busy || confirmation !== 'DELETE'} onPress={() => void removeAccount()} style={[styles.danger, (busy || confirmation !== 'DELETE') && styles.saveBusy]}>
                <Text style={styles.saveLabel}>{busy ? 'Deleting…' : 'Delete Account'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy} onPress={closeNested} style={styles.cancel}>
                <Text style={styles.cancelLabel}>Keep account</Text>
              </Pressable>
            </View>
          ) : editing ? (
            <ScrollView style={styles.scroll} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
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
              {preview ? (
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void removePhoto()} style={styles.cancel}>
                  <Text style={styles.cancelLabel}>Remove photo</Text>
                </Pressable>
              ) : null}
              <Field label="Name" value={fullName} onChangeText={setFullName} autoCapitalize="words" />
              <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
              {(email.trim() || null) !== (user?.email ?? null) ? (
                <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry />
              ) : null}
              {user?.email && !user.emailVerifiedAt ? (
                <Text style={styles.choiceDetail}>This email is not verified yet.</Text>
              ) : null}
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Phone</Text>
                <Text style={styles.locked}>{user?.mobile || 'No phone on this account'}</Text>
              </View>
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => void saveProfile()} style={[styles.save, busy && styles.saveBusy]}>
                <Text style={styles.saveLabel}>{busy ? 'Saving…' : 'Save profile'}</Text>
              </Pressable>
            </ScrollView>
          ) : (
            <View style={styles.body}>
              <Pressable accessibilityRole="button" onPress={() => setEditing(true)} style={styles.choice}>
                <View style={styles.choiceIcon}>
                  <MaterialSymbol ios="pencil" android="edit" size={20} color={flow.teal} />
                </View>
                <View style={styles.choiceText}>
                  <Text style={styles.choiceLabel}>Update profile</Text>
                  <Text style={styles.choiceDetail}>Change your name, email, or phone</Text>
                </View>
              </Pressable>
              {user?.email && !user.emailVerifiedAt ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    onClose();
                    router.push('/verify-email');
                  }}
                  style={styles.choice}>
                  <View style={styles.choiceIcon}>
                    <MaterialSymbol ios="envelope" android="mail" size={20} color={flow.teal} />
                  </View>
                  <View style={styles.choiceText}>
                    <Text style={styles.choiceLabel}>Verify email</Text>
                    <Text style={styles.choiceDetail}>Confirm that you own this email address</Text>
                  </View>
                </Pressable>
              ) : null}
              {biometricReady ? (
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void toggleBiometric()} style={styles.choice}>
                  <View style={styles.choiceIcon}>
                    <MaterialSymbol ios="faceid" android="fingerprint" size={20} color={flow.teal} />
                  </View>
                  <View style={styles.choiceText}>
                    <Text style={styles.choiceLabel}>{biometricOn ? `Turn off ${biometricName} on this device` : `Enable ${biometricName}`}</Text>
                    <Text style={styles.choiceDetail}>
                      {biometricOn ? 'Other devices keep biometric sign-in' : 'Sign in on this device without typing your password'}
                    </Text>
                  </View>
                </Pressable>
              ) : null}
              {biometricReady && biometricOn ? (
                <Pressable accessibilityRole="button" disabled={busy} onPress={() => void turnOffBiometricEverywhere()} style={styles.choice}>
                  <View style={styles.choiceIcon}>
                    <MaterialSymbol ios="faceid" android="fingerprint" size={20} color={flow.teal} />
                  </View>
                  <View style={styles.choiceText}>
                    <Text style={styles.choiceLabel}>{`Turn off ${biometricName} on all devices`}</Text>
                    <Text style={styles.choiceDetail}>Every device will need a password to sign in</Text>
                  </View>
                </Pressable>
              ) : null}
              {simulationReady ? (
                <Pressable accessibilityRole="button" onPress={() => { onClose(); router.push('/legacy-simulation'); }} style={styles.choice}>
                  <View style={styles.choiceIcon}>
                    <MaterialSymbol ios="flask" android="science" size={20} color={flow.teal} />
                  </View>
                  <View style={styles.choiceText}>
                    <Text style={styles.choiceLabel}>Developer Tools</Text>
                    <Text style={styles.choiceDetail}>Legacy Simulation · Test data only</Text>
                  </View>
                </Pressable>
              ) : null}
              <Pressable accessibilityRole="button" onPress={openFamily} style={styles.choice}>
                <View style={styles.choiceIcon}>
                  <MaterialSymbol ios="person.2.fill" android="family_restroom" size={20} color={flow.teal} />
                </View>
                <View style={styles.choiceText}>
                  <Text style={styles.choiceLabel}>Family</Text>
                  <Text style={styles.choiceDetail}>People who share this account</Text>
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={openLeaveFamily} style={styles.choice}>
                <View style={styles.choiceIcon}>
                  <MaterialSymbol ios="rectangle.portrait.and.arrow.right" android="logout" size={20} color={flow.teal} />
                </View>
                <View style={styles.choiceText}>
                  <Text style={styles.choiceLabel}>Family management</Text>
                  <Text style={styles.choiceDetail}>Transfer ownership or leave family</Text>
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => { setError(null); setConfirmation(''); setDeleting(true); }} style={styles.choice}>
                <View style={[styles.choiceIcon, styles.choiceIconDanger]}>
                  <MaterialSymbol ios="trash" android="delete" size={20} color="#BA1A1A" />
                </View>
                <View style={styles.choiceText}>
                  <Text style={[styles.choiceLabel, styles.signOutLabel]}>Delete Account</Text>
                  <Text style={styles.choiceDetail}>Remove this sign-in for good</Text>
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={confirmSignOut} style={styles.choice}>
                <View style={[styles.choiceIcon, styles.choiceIconDanger]}>
                  <MaterialSymbol ios="rectangle.portrait.and.arrow.right" android="logout" size={20} color="#BA1A1A" />
                </View>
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
  secureTextEntry,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
  autoCapitalize?: 'none' | 'words';
  secureTextEntry?: boolean;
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
        secureTextEntry={secureTextEntry}
        style={styles.input}
        placeholderTextColor={flow.muted}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(27, 28, 26, 0.4)',
  },
  sheet: {
    maxHeight: '90%',
    padding: 20,
    gap: 16,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: flow.cream,
    borderTopWidth: 1,
    borderTopColor: flow.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: flow.border,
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
    backgroundColor: flow.tealSoft,
  },
  initialsText: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    fontWeight: '700',
    color: flow.teal,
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
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: flow.border,
    backgroundColor: flow.card,
  },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: flow.tealSoft,
  },
  titles: {
    flex: 1,
    minWidth: 0,
  },
  name: {
    fontFamily: stitchFontFamily,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: flow.ink,
  },
  contact: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: flow.muted,
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: flow.card,
    borderWidth: 1,
    borderColor: flow.border,
  },
  scroll: {
    maxHeight: 520,
  },
  body: {
    gap: 10,
  },
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: flow.border,
    backgroundColor: flow.card,
  },
  choiceIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: flow.tealSoft,
  },
  choiceIconDanger: {
    backgroundColor: '#FFDAD6',
  },
  choiceText: {
    flex: 1,
    gap: 2,
  },
  choiceLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '700',
    color: flow.ink,
  },
  signOutLabel: {
    color: '#BA1A1A',
  },
  choiceDetail: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: flow.muted,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: flow.ink,
  },
  input: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: flow.border,
    backgroundColor: flow.card,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: flow.ink,
  },
  locked: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: flow.border,
    backgroundColor: flow.tealSoft,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 22,
    color: flow.muted,
  },
  error: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: '#BA1A1A',
  },
  save: {
    marginTop: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: flow.teal,
  },
  danger: {
    marginTop: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: '#BA1A1A',
  },
  cancel: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: flow.teal,
    backgroundColor: flow.card,
  },
  cancelLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '700',
    color: flow.teal,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: flow.border,
    backgroundColor: flow.card,
  },
  noticeText: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: flow.ink,
  },
  saveBusy: {
    opacity: 0.6,
  },
  saveLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
