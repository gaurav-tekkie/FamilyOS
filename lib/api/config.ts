import Constants from 'expo-constants';

const configured = process.env.EXPO_PUBLIC_API_URL;

function devApiUrl(): string {
  // hostUri is the Metro host the phone already used to load the bundle, including its port.
  // metro.config.js forwards /api to the local API so the phone does not need port 3000 open.
  const hostUri = Constants.expoConfig?.hostUri?.replace(/\/$/, '');
  if (hostUri) {
    return `http://${hostUri}/api/v1`;
  }
  return 'http://localhost:3000/api/v1';
}

export const apiBaseUrl = configured ?? devApiUrl();
