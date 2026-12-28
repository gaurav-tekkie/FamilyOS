import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { BiometricLock } from '@/components/auth/BiometricLock';
import { DocumentViewer } from '@/components/documents/DocumentViewer';
import { stitchColors } from '@/constants/stitch';
import { AuthProvider, useAuth } from '@/lib/auth/session';

export { ErrorBoundary } from 'expo-router';

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="dark" />
      <RootNavigator />
    </AuthProvider>
  );
}

function RootNavigator() {
  const { status } = useAuth();
  if (status === 'loading') {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={stitchColors.primaryContainer} />
      </View>
    );
  }
  if (status === 'locked') {
    return <BiometricLock />;
  }

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: stitchColors.surface },
        }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="verify-email" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="restore-archive" />
        <Stack.Screen name="legacy-recipients" />
        <Stack.Screen name="legacy-setup" />
        <Stack.Screen name="legacy-review" />
        <Stack.Screen name="legacy-simulation" />
        <Stack.Screen name="readiness" />
        <Stack.Screen name="finding-archive" />
      </Stack>
      <DocumentViewer />
    </>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.surface,
  },
});
