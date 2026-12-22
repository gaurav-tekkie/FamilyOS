import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';

export function goBackOr(fallback: Href = '/') {
  if (router.canGoBack()) {
    router.back();
    return;
  }
  router.replace(fallback);
}

export function FlowHeader({ onBack, fallback = '/' }: { onBack?: () => void; fallback?: Href }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onBack ?? (() => goBackOr(fallback))} style={styles.back}>
        <MaterialSymbol ios="chevron.left" android="arrow_back" size={20} color="#1B1C1A" />
        <Text style={styles.backLabel}>Back</Text>
      </Pressable>
      <View style={styles.brand}>
        <Image accessibilityLabel="Family OS" source={require('@/assets/images/icon.png')} resizeMode="cover" style={styles.logo} />
        <Text style={styles.brandName}>Family OS</Text>
      </View>
      <View style={styles.spacer} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
    backgroundColor: '#FBF9F5',
  },
  back: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minWidth: 72,
    paddingVertical: 8,
  },
  backLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  brand: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  logo: {
    width: 28,
    height: 28,
    borderRadius: 8,
  },
  brandName: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    color: '#0B4D47',
  },
  spacer: {
    minWidth: 72,
  },
});
