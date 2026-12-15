import { StyleSheet, Text, View } from 'react-native';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';

const SIZE = 96;
const STROKE = 8;
const STEPS = 48;

export function ReadinessRing({ score }: { score: number | null }) {
  const progress = Math.max(0, Math.min(100, score ?? 0));
  const color = ringColor(progress);
  const radius = (SIZE - STROKE) / 2;
  const center = SIZE / 2;

  return (
    <View style={styles.wrap}>
      {Array.from({ length: STEPS }, (_, index) => {
        const turn = (index / STEPS) * Math.PI * 2 - Math.PI / 2;
        const filled = progress > 0 && ((index + 1) / STEPS) * 100 <= progress + 0.01;
        return (
          <View
            key={index}
            style={[
              styles.mark,
              {
                left: center + radius * Math.cos(turn) - STROKE / 2,
                top: center + radius * Math.sin(turn) - STROKE / 2,
                backgroundColor: filled ? color : stitchColors.surfaceContainerHighest,
              },
            ]}
          />
        );
      })}
      <View style={styles.center}>
        <Text style={styles.score}>
          {score == null ? '—' : Math.round(score)}
          <Text style={styles.percent}>%</Text>
        </Text>
        <Text style={styles.caption}>Family Ready</Text>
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
    width: SIZE,
    height: SIZE,
    flexShrink: 0,
    overflow: 'hidden',
  },
  mark: {
    position: 'absolute',
    width: STROKE,
    height: STROKE,
    borderRadius: STROKE / 2,
  },
  center: {
    position: 'absolute',
    top: STROKE + 4,
    left: STROKE + 4,
    width: SIZE - (STROKE + 4) * 2,
    height: SIZE - (STROKE + 4) * 2,
    borderRadius: (SIZE - (STROKE + 4) * 2) / 2,
    backgroundColor: stitchColors.surfaceContainerLowest,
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
  percent: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
    color: stitchColors.onSurfaceVariant,
  },
  caption: {
    marginTop: 2,
    fontFamily: stitchFontFamily,
    fontSize: 9,
    lineHeight: 11,
    letterSpacing: 0.3,
    fontWeight: '700',
    color: stitchColors.onSurfaceVariant,
    textAlign: 'center',
    textTransform: 'uppercase',
  },
});
