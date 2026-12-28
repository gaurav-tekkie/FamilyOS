import { authenticateBiometric, biometricLabel, biometricLoginEnabled, readBiometricDeviceToken } from '@/lib/auth/biometric';

export type LegacyConfirmation = {
  password?: string;
  deviceToken?: string;
};

export async function biometricLegacyConfirmation(action: string): Promise<LegacyConfirmation | null> {
  if (!(await biometricLoginEnabled())) return null;
  const label = await biometricLabel();
  const confirmed = await authenticateBiometric(`${action} with ${label}`);
  if (!confirmed) return null;
  const deviceToken = await readBiometricDeviceToken();
  return deviceToken ? { deviceToken } : null;
}

export async function legacyBiometricReady(): Promise<{ ready: boolean; label: string }> {
  const [ready, label] = await Promise.all([biometricLoginEnabled(), biometricLabel()]);
  return { ready, label };
}

export async function confirmationForLegacyAction(action: string, password: string): Promise<LegacyConfirmation> {
  const typed = password.trim();
  if (typed) return { password: typed };
  const biometric = await biometricLegacyConfirmation(action);
  if (biometric) return biometric;
  if (await biometricLoginEnabled()) {
    throw new Error('Confirm with biometrics, or enter your password.');
  }
  throw new Error('Enter your password to continue.');
}
