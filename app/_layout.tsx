import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { DocumentViewer } from '@/components/documents/DocumentViewer';
import { colors } from '@/constants/theme';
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

  return (
    <>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.ivory },
        }}>
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="restore-archive" />
        <Stack.Screen name="legacy-recipients" />
        <Stack.Screen name="legacy-setup" />
        <Stack.Screen name="legacy-review" />
        <Stack.Screen name="readiness" />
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
