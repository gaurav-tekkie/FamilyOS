import { StyleSheet, Text, View } from 'react-native';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';

const STEPS = 48;

export function ReadinessRing({
  score,
  size = 96,
  caption = 'Family\nReady',
}: {
  score: number | null;
  size?: number;
  caption?: string;
}) {
  const progress = Math.max(0, Math.min(100, score ?? 0));
  const color = ringColor(progress);
  const stroke = size >= 120 ? 10 : 8;
  const radius = (size - stroke) / 2;
  const center = size / 2;
  const inset = stroke + 4;
  const inner = size - inset * 2;

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      {Array.from({ length: STEPS }, (_, index) => {
        const turn = (index / STEPS) * Math.PI * 2 - Math.PI / 2;
        const filled = progress > 0 && ((index + 1) / STEPS) * 100 <= progress + 0.01;
        return (
          <View
            key={index}
            style={[
              styles.mark,
              {
                width: stroke,
                height: stroke,
                borderRadius: stroke / 2,
                left: center + radius * Math.cos(turn) - stroke / 2,
                top: center + radius * Math.sin(turn) - stroke / 2,
                backgroundColor: filled ? color : stitchColors.surfaceContainerHighest,
              },
            ]}
          />
        );
      })}
      <View
        style={[
          styles.center,
          {
            top: inset,
            left: inset,
            width: inner,
            height: inner,
            borderRadius: inner / 2,
          },
        ]}>
        <Text style={[styles.score, size >= 120 && styles.scoreLarge]}>
          {score == null ? '—' : Math.round(score)}
          {score == null ? null : <Text style={[styles.percent, size >= 120 && styles.percentLarge]}>%</Text>}
        </Text>
        <Text style={[styles.caption, size >= 120 && styles.captionLarge]}>{caption}</Text>
      </View>
    </View>
  );
}

function ringColor(score: number): string {
  if (score >= 100) return '#1F7A6B';
  if (score >= 75) return '#E07A2F';
  if (score > 50) return '#D4A017';
  return '#C24141';
}

const styles = StyleSheet.create({
  wrap: {
    flexShrink: 0,
    overflow: 'hidden',
  },
  mark: {
    position: 'absolute',
  },
  center: {
    position: 'absolute',
    backgroundColor: '#E5F3F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  score: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 18,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  scoreLarge: {
    fontSize: 28,
    lineHeight: 32,
  },
  percent: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
    color: stitchColors.onSurfaceVariant,
  },
  percentLarge: {
    fontSize: 16,
    lineHeight: 20,
  },
  caption: {
    marginTop: 1,
    fontFamily: stitchFontFamily,
    fontSize: 9,
    lineHeight: 11,
    letterSpacing: 0.2,
    fontWeight: '700',
    color: '#3D4F4B',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
  captionLarge: {
    fontSize: 12,
    lineHeight: 16,
    textTransform: 'none',
  },
});
