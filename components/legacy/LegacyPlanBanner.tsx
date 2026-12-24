import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';

type LegacyPlanBannerProps = {
  armed: boolean;
  hasRule: boolean;
  inactivityDays: number | null;
  lastCheckInAt: string | null;
  busy?: boolean;
  onCheckIn: () => void;
};

export function LegacyPlanBanner({ armed, hasRule, inactivityDays, lastCheckInAt, busy, onCheckIn }: LegacyPlanBannerProps) {
  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.35, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.card}>
      <View style={styles.copy}>
        <View style={styles.icon}>
          <MaterialSymbol ios="lock.shield" android="shield_lock" size={18} color={stitchColors.tertiaryFixed} />
        </View>
        <View style={styles.text}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>{armed ? 'Family plan is on' : hasRule ? 'Family plan saved' : 'Set up your family plan'}</Text>
            <View style={styles.armed}>
              <Animated.View style={[styles.armedDot, { opacity: pulse }]} />
              <Text style={styles.armedLabel}>{planLabel(armed, hasRule, inactivityDays)}</Text>
            </View>
          </View>
          <View style={styles.checkInRow}>
            <View style={styles.checkDot} />
            <Text style={styles.checkIn}>{checkInLabel(lastCheckInAt)}</Text>
          </View>
        </View>
      </View>
      <Pressable accessibilityLabel={busy ? 'Saving check-in' : 'Check in'} accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} onPress={onCheckIn} disabled={busy} style={styles.button}>
        <Text style={styles.buttonLabel}>{busy ? 'Saving...' : 'Check in'}</Text>
      </Pressable>
    </View>
  );
}

function planLabel(armed: boolean, hasRule: boolean, inactivityDays: number | null): string {
  if (!hasRule) return 'Not set';
  if (!armed) return 'Private';
  return inactivityDays == null ? 'Sharing on' : `Sharing on • ${inactivityDays}d check-in`;
}

function checkInLabel(value: string | null): string {
  if (!value) return 'No check-in yet';
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86_400_000);
  if (days <= 0) return 'Last check-in: today';
  if (days === 1) return 'Last check-in: 1 day ago';
  return `Last check-in: ${days} days ago`;
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.primaryContainer,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
    elevation: 4,
  },
  copy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(86, 94, 116, 0.2)',
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: stitchColors.onPrimary,
  },
  armed: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(0, 33, 19, 0.8)',
  },
  armedDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: stitchColors.onTertiaryContainer,
  },
  armedLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.4,
    fontWeight: '700',
    color: stitchColors.tertiaryFixed,
  },
  checkInRow: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  checkDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: stitchColors.onTertiaryContainer,
  },
  checkIn: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.primaryFixedDim,
  },
  button: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  buttonLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '600',
    color: stitchColors.primaryFixed,
  },
});
