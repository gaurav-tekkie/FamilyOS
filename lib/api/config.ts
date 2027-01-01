import Constants from 'expo-constants';
import { Platform } from 'react-native';

const configured = process.env.EXPO_PUBLIC_API_URL;
const productionApp = process.env.EXPO_PUBLIC_APP_ENV === 'production';

function devApiUrl(): string {
  // Web talks to the Metro origin that served the page. metro.config.js then
  // forwards /api to port 3000, or to FAMILYOS_API_PORT when that override is set.
  // Constants.expoConfig.hostUri is not available on web, so a localhost:3000
  // fallback would send the 8082 session to the normal familyos API.
  if (Platform.OS === 'web' && typeof globalThis.location?.origin === 'string') {
    return `${globalThis.location.origin}/api/v1`;
  }
  // hostUri is the Metro host the phone already used to load the bundle, including its port.
  const hostUri = Constants.expoConfig?.hostUri?.replace(/\/$/, '');
  if (hostUri) {
    return `http://${hostUri}/api/v1`;
  }
  return 'http://localhost:3000/api/v1';
}

function productionApiUrl(value: string | undefined): string {
  if (!value || !value.startsWith('https://')) {
    throw new Error('Production builds require an HTTPS API URL');
  }
  return value;
}

export const apiBaseUrl = productionApp ? productionApiUrl(configured) : (configured ?? devApiUrl());
