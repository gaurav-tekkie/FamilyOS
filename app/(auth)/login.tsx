import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AuthButton, AuthError, AuthField, AuthScreen } from '@/components/auth/AuthForm';
import { stitchFontFamily } from '@/constants/stitch';
import * as authApi from '@/lib/auth/api';
import {
  authenticateBiometric,
  biometricLabel,
  biometricLoginEnabled,
  offerBiometricAfterSignIn,
  readBiometricDeviceToken,
} from '@/lib/auth/biometric';
import { authErrorMessage } from '@/lib/auth/errors';
import { identifierIssue, splitIdentifier } from '@/lib/auth/identifier';
import { useAuth } from '@/lib/auth/session';

export default function LoginScreen() {
  const { signIn } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [biometricReady, setBiometricReady] = useState(false);
  const [biometricName, setBiometricName] = useState('biometrics');

  useEffect(() => {
    void (async () => {
      const [ready, label] = await Promise.all([biometricLoginEnabled(), biometricLabel()]);
      setBiometricReady(ready);
      setBiometricName(label);
    })();
  }, []);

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
      await offerBiometricAfterSignIn();
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not sign in'));
    } finally {
      setBusy(false);
    }
  }

  async function submitBiometric() {
    setBusy(true);
    setError(null);
    try {
      const confirmed = await authenticateBiometric(`Sign in with ${biometricName}`);
      if (!confirmed) {
        setError(`Use ${biometricName} or enter your password.`);
        return;
      }
      const deviceToken = await readBiometricDeviceToken();
      if (!deviceToken) {
        setBiometricReady(false);
        setError('Biometric sign-in is not set up on this device.');
        return;
      }
      const response = await authApi.deviceLogin(deviceToken);
      await signIn(response);
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not sign in with biometrics'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Welcome back" subtitle="Sign in to your Family OS account." illustration="login">
      <AuthField label="Email or mobile" value={identifier} onChangeText={setIdentifier} placeholder="Email or mobile number" ios="envelope" android="mail" />
      <AuthField label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Password" ios="lock" android="lock" />
      <AuthError message={error} />
      <AuthButton label="Sign In" onPress={() => void submit()} busy={busy} />
      {biometricReady ? (
        <AuthButton label={`Sign in with ${biometricName}`} onPress={() => void submitBiometric()} busy={busy} />
      ) : null}
      <View style={styles.links}>
        <Link href="/(auth)/forgot-password" style={styles.link}>
          Forgot password?
        </Link>
        <Link href="/(auth)/register" style={styles.link}>
          Create an account
        </Link>
      </View>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 12,
    rowGap: 8,
    paddingTop: 4,
  },
  link: {
    flexShrink: 0,
    fontFamily: stitchFontFamily,
    fontSize: 14,
    fontWeight: '700',
    color: '#C45C26',
  },
});
