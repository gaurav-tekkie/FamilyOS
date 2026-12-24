import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { AuthButton, AuthError, AuthField, AuthScreen } from '@/components/auth/AuthForm';
import { stitchFontFamily } from '@/constants/stitch';
import * as authApi from '@/lib/auth/api';
import { authErrorMessage } from '@/lib/auth/errors';
import { identifierIssue, splitIdentifier } from '@/lib/auth/identifier';

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ identifier?: string }>();
  const [identifier, setIdentifier] = useState(typeof params.identifier === 'string' ? params.identifier : '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const issue = identifierIssue(identifier);
    if (issue) {
      setError(issue);
      setBusy(false);
      return;
    }
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit reset code');
      setBusy(false);
      return;
    }
    try {
      await authApi.resetPassword({ ...splitIdentifier(identifier), code: code.trim(), password });
      router.replace('/(auth)/login');
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not reset the password'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Choose a new password" subtitle="Enter the 6-digit reset code and a new password. Existing sessions are signed out." illustration="reset">
      <AuthField label="Email or mobile" value={identifier} onChangeText={setIdentifier} placeholder="Email or mobile number" ios="envelope" android="mail" />
      <AuthField label="Reset code" value={code} onChangeText={setCode} placeholder="6-digit code" keyboardType="number-pad" maxLength={6} ios="key" android="key" />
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
