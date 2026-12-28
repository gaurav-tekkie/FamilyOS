import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { AuthButton, AuthError, AuthField, AuthScreen } from '@/components/auth/AuthForm';
import { stitchFontFamily } from '@/constants/stitch';
import * as authApi from '@/lib/auth/api';
import { offerBiometricAfterSignIn } from '@/lib/auth/biometric';
import { authErrorMessage } from '@/lib/auth/errors';
import { useAuth } from '@/lib/auth/session';

export default function VerifyEmailScreen() {
  const { replaceUser, signOut, status, user } = useAuth();
  const [code, setCode] = useState('');
  const [email, setEmail] = useState(user?.email ?? '');
  const [password, setPassword] = useState('');
  const [correcting, setCorrecting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status === 'signedOut') {
    return <Redirect href="/(auth)/login" />;
  }

  async function verify() {
    setBusy(true);
    setError(null);
    setMessage(null);
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit verification code.');
      setBusy(false);
      return;
    }
    try {
      const updated = await authApi.verifyEmail(code.trim());
      replaceUser(updated);
      setMessage('Your email is verified.');
      await offerBiometricAfterSignIn();
      router.replace('/(tabs)');
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not verify that code'));
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await authApi.resendEmailVerification();
      setMessage(result.message);
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not resend the code'));
    } finally {
      setBusy(false);
    }
  }

  async function saveEmail() {
    setBusy(true);
    setError(null);
    setMessage(null);
    if (!email.trim()) {
      setError('Enter your email address.');
      setBusy(false);
      return;
    }
    if (!password) {
      setError('Enter your password to change this email.');
      setBusy(false);
      return;
    }
    try {
      const updated = await authApi.changeEmail({ email: email.trim(), password });
      replaceUser(updated);
      setCorrecting(false);
      setPassword('');
      setCode('');
      setMessage('We sent a verification code to your email address.');
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not update that email'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen
      title="Verify your email"
      subtitle={correcting ? 'Enter the correct email address and your password.' : 'Enter the code we sent to your email.'}
      illustration="register">
      {correcting ? (
        <>
          <AuthField label="Email Address" value={email} onChangeText={setEmail} keyboardType="email-address" placeholder="Email address" ios="envelope" android="mail" />
          <AuthField label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Password" ios="lock" android="lock" />
          <AuthError message={error} />
          {message ? <Text style={styles.success}>{message}</Text> : null}
          <AuthButton label="Send a new code" onPress={() => void saveEmail()} busy={busy} />
        </>
      ) : (
        <>
          <AuthField label="Verification code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} placeholder="6-digit code" ios="key" android="key" />
          <AuthError message={error} />
          {message ? <Text style={styles.success}>{message}</Text> : null}
          <AuthButton label="Verify Email" onPress={() => void verify()} busy={busy} />
          <Pressable accessibilityRole="button" onPress={() => void resend()} disabled={busy}>
            <Text style={styles.link}>Didn&apos;t receive it? Resend code</Text>
          </Pressable>
        </>
      )}
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          setCorrecting((current) => !current);
          setError(null);
          setMessage(null);
        }}>
        <Text style={styles.link}>{correcting ? 'Back to verification' : 'Need to correct your email?'}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => router.replace('/(tabs)')}>
        <Text style={styles.link}>Continue to Family OS</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => void signOut()}>
        <Text style={styles.link}>Sign out</Text>
      </Pressable>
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
  success: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    color: '#0B4D47',
    textAlign: 'center',
  },
});
