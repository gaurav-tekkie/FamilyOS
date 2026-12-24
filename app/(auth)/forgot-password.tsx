import { Link, router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { AuthButton, AuthError, AuthField, AuthScreen } from '@/components/auth/AuthForm';
import { stitchFontFamily } from '@/constants/stitch';
import * as authApi from '@/lib/auth/api';
import { authErrorMessage } from '@/lib/auth/errors';
import { identifierIssue, splitIdentifier } from '@/lib/auth/identifier';

export default function ForgotPasswordScreen() {
  const [identifier, setIdentifier] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    setMessage(null);
    const issue = identifierIssue(identifier);
    if (issue) {
      setError(issue);
      setBusy(false);
      return;
    }
    try {
      const result = await authApi.forgotPassword(splitIdentifier(identifier));
      setMessage(result.message);
      router.push({ pathname: '/(auth)/reset-password', params: { identifier: identifier.trim() } });
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not request a reset'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Reset Password" subtitle="Enter the email or mobile number for your account. A 6-digit reset code is required to create a new password." illustration="reset">
      <AuthField label="Email or mobile" value={identifier} onChangeText={setIdentifier} placeholder="Email or mobile number" ios="envelope" android="mail" />
      <AuthError message={error} />
      {message ? <Text style={styles.message}>{message}</Text> : null}
      <AuthButton label="Send Reset Instructions" onPress={() => void submit()} busy={busy} />
      <Link href="/(auth)/reset-password" style={styles.link}>
        I already have a reset code
      </Link>
      <Link href="/(auth)/login" style={styles.link}>
        Back to Sign In
      </Link>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  message: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: '#5C534C',
  },
  link: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '600',
    color: '#C45C26',
    textAlign: 'center',
  },
});
