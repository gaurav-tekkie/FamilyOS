import { Link, Stack } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { flow } from '@/constants/flow';
import { stitchFontFamily } from '@/constants/stitch';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Not found', headerShown: true }} />
      <View style={styles.container}>
        <Text style={styles.title}>This screen is not part of Family OS.</Text>
        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>Back to overview</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: flow.cream,
    gap: 12,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 20,
    fontWeight: '700',
    color: flow.ink,
    textAlign: 'center',
  },
  link: {
    paddingVertical: 8,
  },
  linkText: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '700',
    color: flow.teal,
  },
});
