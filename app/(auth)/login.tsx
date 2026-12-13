import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { AuthButton, AuthError, AuthField, AuthScreen } from '@/components/auth/AuthForm';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import * as authApi from '@/lib/auth/api';
import { authErrorMessage } from '@/lib/auth/errors';
import { identifierIssue, splitIdentifier } from '@/lib/auth/identifier';
import { useAuth } from '@/lib/auth/session';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [identifier, setIdentifier] = useState('');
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
    try {
      const response = await authApi.login({ ...splitIdentifier(identifier), password });
      await signIn(response);
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not sign in'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Welcome back" subtitle="Sign in with the email or mobile number on your Family OS account.">
      <AuthField label="Email or mobile" value={identifier} onChangeText={setIdentifier} placeholder="name@email.com or 10-digit mobile" />
      <AuthField label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Password" />
      <AuthError message={error} />
      <AuthButton label="Sign in" onPress={() => void submit()} busy={busy} />
      <Link href="/(auth)/forgot-password" style={styles.link}>
        Forgot password
      </Link>
      <Link href="/(auth)/register" style={styles.link}>
        Create an account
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
