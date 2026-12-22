import { Redirect, Stack } from 'expo-router';

import { useAuth } from '@/lib/auth/session';

export default function AuthLayout() {
  const { status } = useAuth();
  if (status === 'signedIn' || status === 'locked') {
    return <Redirect href="/(tabs)" />;
  }

  return <Stack screenOptions={{ headerShown: false }} />;
}
