import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const ACCESS = 'familyos.accessToken';
const REFRESH = 'familyos.refreshToken';

export type StoredSession = {
  accessToken: string;
  refreshToken: string;
};

export async function readSession(): Promise<StoredSession | null> {
  const [accessToken, refreshToken] = await Promise.all([read(ACCESS), read(REFRESH)]);
  if (!accessToken || !refreshToken) {
    return null;
  }
  return { accessToken, refreshToken };
}

export async function writeSession(session: StoredSession): Promise<void> {
  await Promise.all([write(ACCESS, session.accessToken), write(REFRESH, session.refreshToken)]);
}

export async function clearSession(): Promise<void> {
  await Promise.all([remove(ACCESS), remove(REFRESH)]);
}

export async function readStoredValue(key: string): Promise<string | null> {
  return read(key);
}

export async function writeStoredValue(key: string, value: string): Promise<void> {
  await write(key, value);
}

export async function removeStoredValue(key: string): Promise<void> {
  await remove(key);
}

async function read(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return globalThis.localStorage?.getItem(key) ?? null;
  }
  return SecureStore.getItemAsync(key);
}

async function write(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function remove(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    globalThis.localStorage?.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}
