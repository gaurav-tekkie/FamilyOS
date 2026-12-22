import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { AuthButton, AuthError, AuthScreen } from '@/components/auth/AuthForm';
import { stitchFontFamily } from '@/constants/stitch';
import { authenticateBiometric, biometricLabel } from '@/lib/auth/biometric';
import { useAuth } from '@/lib/auth/session';

export function BiometricLock() {
  const { unlock, signOut } = useAuth();
  const [label, setLabel] = useState('biometrics');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const nextLabel = await biometricLabel();
      if (!active) return;
      setLabel(nextLabel);
      setBusy(true);
      setError(null);
      try {
        const confirmed = await authenticateBiometric(`Unlock Family OS with ${nextLabel}`);
        if (!active) return;
        if (!confirmed) {
          setError(`Use ${nextLabel} to open Family OS, or sign in with your password.`);
          return;
        }
        await unlock();
      } catch {
        if (active) setError('Could not unlock Family OS. Sign in with your password.');
      } finally {
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [unlock]);

  async function unlockWithBiometrics() {
    setBusy(true);
    setError(null);
    try {
      const confirmed = await authenticateBiometric(`Unlock Family OS with ${label}`);
      if (!confirmed) {
        setError(`Use ${label} to open Family OS, or sign in with your password.`);
        return;
      }
      await unlock();
    } catch {
      setError('Could not unlock Family OS. Sign in with your password.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Unlock Family OS" subtitle={`Confirm ${label} to open your family records on this device.`} illustration="unlock">
      <AuthError message={error} />
      <AuthButton label={`Unlock with ${label}`} onPress={() => void unlockWithBiometrics()} busy={busy} />
      <Text onPress={() => void signOut()} style={styles.link}>
        Sign in with password
      </Text>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  link: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '600',
    color: '#C45C26',
    textAlign: 'center',
  },
});
