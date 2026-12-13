import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { AuthButton, AuthError, AuthField, AuthScreen } from '@/components/auth/AuthForm';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import * as authApi from '@/lib/auth/api';
import { authErrorMessage } from '@/lib/auth/errors';
import { identifierIssue, splitIdentifier } from '@/lib/auth/identifier';
import { useAuth } from '@/lib/auth/session';

export default function RegisterScreen() {
  const { signIn } = useAuth();
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      setBusy(false);
      return;
    }
    const issue = identifierIssue(identifier);
    if (issue) {
      setError(issue);
      setBusy(false);
      return;
    }
    try {
      const response = await authApi.register({
        fullName,
        password,
        ...splitIdentifier(identifier),
      });
      await signIn(response);
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not create the account'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Create your account" subtitle="Use an email address or mobile number. You will be signed in immediately.">
      <AuthField label="Full name" value={fullName} onChangeText={setFullName} autoCapitalize="words" placeholder="Your name" />
      <AuthField label="Email or mobile" value={identifier} onChangeText={setIdentifier} placeholder="name@email.com or 10-digit mobile" />
      <AuthField label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="At least 8 characters" />
      <AuthField label="Confirm password" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholder="Re-enter your password" />
      <AuthError message={error} />
      <AuthButton label="Create account" onPress={() => void submit()} busy={busy} />
      <Link href="/(auth)/login" style={styles.link}>
        Already have an account
      </Link>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  link: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '600',
    color: stitchColors.secondary,
    textAlign: 'center',
  },
});
