import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

import * as authApi from '@/lib/auth/api';
import { readStoredValue, removeStoredValue, writeStoredValue } from '@/lib/auth/storage';
import { showAlert } from '@/lib/ui/alert';

const ENABLED = 'familyos.biometricEnabled';
const TOKEN = 'familyos.deviceLoginToken';
const ENROLLMENT = 'familyos.deviceEnrollmentSecret';
const PROMPTED = 'familyos.biometricPrompted';

export async function biometricAvailable(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const [hardware, enrolled] = await Promise.all([
    LocalAuthentication.hasHardwareAsync(),
    LocalAuthentication.isEnrolledAsync(),
  ]);
  return hardware && enrolled;
}

export async function biometricLabel(): Promise<string> {
  if (Platform.OS === 'web') return 'Biometrics';
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    return Platform.OS === 'ios' ? 'Face ID' : 'face unlock';
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    return Platform.OS === 'ios' ? 'Touch ID' : 'fingerprint';
  }
  return 'biometrics';
}

export async function biometricLoginEnabled(): Promise<boolean> {
  if (!(await biometricAvailable())) return false;
  const [enabled, token] = await Promise.all([readStoredValue(ENABLED), readStoredValue(TOKEN)]);
  return enabled === '1' && Boolean(token);
}

export async function authenticateBiometric(promptMessage: string): Promise<boolean> {
  if (!(await biometricAvailable())) return false;
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage,
    cancelLabel: 'Cancel',
    disableDeviceFallback: false,
  });
  return result.success;
}

export async function enableBiometricLogin(): Promise<void> {
  const confirmed = await authenticateBiometric('Confirm biometrics to enable sign-in');
  if (!confirmed) {
    throw new Error('Biometric confirmation was cancelled');
  }
  const previousDeviceToken = await readStoredValue(TOKEN);
  const enrollmentSecret = await readStoredValue(ENROLLMENT);
  const issued = await authApi.enableDeviceLogin({
    previousDeviceToken: previousDeviceToken ?? undefined,
    enrollmentSecret: enrollmentSecret ?? undefined,
  });
  await writeStoredValue(TOKEN, issued.deviceToken);
  await writeStoredValue(ENROLLMENT, issued.enrollmentSecret);
  await writeStoredValue(ENABLED, '1');
  await writeStoredValue(PROMPTED, '1');
}

export async function disableBiometricLogin(): Promise<void> {
  try {
    const [deviceToken, enrollmentSecret] = await Promise.all([readStoredValue(TOKEN), readStoredValue(ENROLLMENT)]);
    await authApi.disableDeviceLogin({
      deviceToken: deviceToken ?? undefined,
      enrollmentSecret: enrollmentSecret ?? undefined,
    });
  } catch {
    // Local biometric sign-in is cleared even if the server is unreachable.
  }
  await clearBiometricLogin();
}

export async function disableBiometricLoginOnAllDevices(): Promise<void> {
  try {
    await authApi.disableDeviceLogin({ allDevices: true });
  } catch {
    // Local biometric sign-in is cleared even if the server is unreachable.
  }
  await clearBiometricLogin();
}

export async function clearBiometricLogin(): Promise<void> {
  await Promise.all([removeStoredValue(ENABLED), removeStoredValue(TOKEN), removeStoredValue(ENROLLMENT)]);
}

export async function readBiometricDeviceToken(): Promise<string | null> {
  if (!(await biometricLoginEnabled())) return null;
  return readStoredValue(TOKEN);
}

export async function shouldOfferBiometricLogin(): Promise<boolean> {
  if (!(await biometricAvailable())) return false;
  if (await biometricLoginEnabled()) return false;
  return (await readStoredValue(PROMPTED)) !== '1';
}

export async function markBiometricPrompted(): Promise<void> {
  await writeStoredValue(PROMPTED, '1');
}

export async function offerBiometricAfterSignIn(): Promise<void> {
  if (!(await shouldOfferBiometricLogin())) return;
  const label = await biometricLabel();
  await markBiometricPrompted();
  await new Promise<void>((resolve) => {
    showAlert(`Enable ${label}?`, `Use ${label} the next time you sign in on this device.`, [
      { text: 'Not now', style: 'cancel', onPress: () => resolve() },
      {
        text: 'Enable',
        onPress: () => {
          void enableBiometricLogin()
            .catch(() => undefined)
            .finally(() => resolve());
        },
      },
    ]);
  });
}
