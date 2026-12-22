import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { AuthButton, AuthError, AuthField, AuthScreen } from '@/components/auth/AuthForm';
import { stitchFontFamily } from '@/constants/stitch';
import * as authApi from '@/lib/auth/api';
import { authErrorMessage } from '@/lib/auth/errors';

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const [token, setToken] = useState(typeof params.token === 'string' ? params.token : '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await authApi.resetPassword(token.trim(), password);
      router.replace('/(auth)/login');
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not reset the password'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Choose a new password" subtitle="Use the reset token from the previous step. Existing sessions are signed out." illustration="reset">
      <AuthField label="Reset token" value={token} onChangeText={setToken} placeholder="Paste the reset token" ios="key" android="key" />
      <AuthField label="New password" value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 8 characters" ios="lock" android="lock" />
      <AuthError message={error} />
      <AuthButton label="Update password" onPress={() => void submit()} busy={busy} />
      <Link href="/(auth)/login" style={styles.link}>
        Back to Sign In
      </Link>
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
