import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { AuthButton, AuthError, AuthField, AuthScreen } from '@/components/auth/AuthForm';
import { stitchFontFamily } from '@/constants/stitch';
import * as authApi from '@/lib/auth/api';
import { offerBiometricAfterSignIn } from '@/lib/auth/biometric';
import { authErrorMessage } from '@/lib/auth/errors';
import { identifierIssue, splitIdentifier } from '@/lib/auth/identifier';
// OTP helpers stay unused until the commented block below is restored.
// import { REGISTER_OTP_ENABLED, registerOtpIssue } from '@/lib/auth/register-otp';
import { useAuth } from '@/lib/auth/session';

export default function RegisterScreen() {
  const { signIn } = useAuth();
  const [fullName, setFullName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // const [otp, setOtp] = useState('');
  // const [otpSent, setOtpSent] = useState(false);
  // const [otpHint, setOtpHint] = useState<string | null>(null);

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
      // First-time registration OTP is implemented and commented out until a messaging plan is purchased.
      // if (REGISTER_OTP_ENABLED && !otpSent) {
      //   const sent = await authApi.requestRegisterOtp({
      //     fullName,
      //     password,
      //     ...splitIdentifier(identifier),
      //   });
      //   setOtpSent(true);
      //   setOtpHint(sent.otp ? `Development code: ${sent.otp}` : sent.message);
      //   return;
      // }
      // if (REGISTER_OTP_ENABLED) {
      //   const otpIssue = registerOtpIssue(otp);
      //   if (otpIssue) {
      //     setError(otpIssue);
      //     return;
      //   }
      // }
      const response = await authApi.register({
        fullName,
        password,
        ...splitIdentifier(identifier),
        // ...(REGISTER_OTP_ENABLED ? { otp } : {}),
      });
      await signIn(response);
      await offerBiometricAfterSignIn();
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not create the account'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthScreen title="Create your account" subtitle="Get started with Family OS to keep your family's important information safe and organized." illustration="register">
      <AuthField label="Full name" value={fullName} onChangeText={setFullName} autoCapitalize="words" placeholder="Full name" ios="person" android="person" />
      <AuthField label="Email or mobile" value={identifier} onChangeText={setIdentifier} placeholder="Email or mobile number" ios="envelope" android="mail" />
      <AuthField label="Password" value={password} onChangeText={setPassword} secureTextEntry placeholder="Password (at least 8 characters)" ios="lock" android="lock" />
      <AuthField label="Confirm password" value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholder="Confirm password" ios="lock" android="lock" />
      {/* OTP field stays commented until a messaging plan is purchased.
      {otpSent ? (
        <AuthField label="Registration code" value={otp} onChangeText={setOtp} keyboardType="number-pad" maxLength={6} placeholder="6-digit code" />
      ) : null}
      {otpHint ? <AuthError message={otpHint} /> : null}
      */}
      <AuthError message={error} />
      <AuthButton label="Create Account" onPress={() => void submit()} busy={busy} />
      {/* <AuthButton label={otpSent ? 'Verify and create account' : 'Send registration code'} onPress={() => void submit()} busy={busy} /> */}
      <Link href="/(auth)/login" style={styles.link}>
        Already have an account? Sign In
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
