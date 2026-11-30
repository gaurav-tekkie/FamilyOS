import { useEffect, useMemo } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';

export function EmergencyButton() {
  const pulse = useMemo(() => new Animated.Value(0), []);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1000,
          easing: Easing.bezier(0.4, 0, 0.6, 1),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1000,
          easing: Easing.bezier(0.4, 0, 0.6, 1),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  const opacity = pulse.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.45, 0.2, 0] });

  return (
    <View pointerEvents="box-none" style={styles.anchor}>
      <Animated.View pointerEvents="none" style={[styles.halo, { opacity, transform: [{ scale }] }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Emergency Mode"
        onPress={() => router.push('/emergency')}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={styles.emoji}>🚨</Text>
        <Text style={styles.label}>EMERGENCY MODE</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    ...StyleSheet.absoluteFill,
    borderRadius: 999,
    backgroundColor: 'rgba(186, 26, 26, 0.45)',
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: stitchColors.error,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 8,
  },
  pressed: {
    transform: [{ scale: 0.95 }],
  },
  emoji: {
    fontSize: 18,
    lineHeight: 22,
  },
  label: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '700',
    color: stitchColors.onError,
  },
});
