import { StyleSheet, Text, View } from 'react-native';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';

const SIZE = 96;
const STROKE = 9;
const RADIUS = SIZE / 2;

export function ReadinessRing({ score }: { score: number | null }) {
  const progress = Math.max(0, Math.min(100, score ?? 0));
  const rightRotation = progress >= 50 ? '180deg' : `${progress * 3.6}deg`;
  const leftRotation = progress >= 50 ? `${(progress - 50) * 3.6}deg` : '0deg';
  const color = ringColor(progress);

  return (
    <View style={styles.wrap}>
      <View style={styles.track}>
        <View style={styles.halfClipLeft}>
          <View style={[styles.leftFill, { backgroundColor: color, transform: leftTurn(leftRotation) }]} />
        </View>
        <View style={styles.halfClipRight}>
          <View style={[styles.rightFill, { backgroundColor: color, transform: rightTurn(rightRotation) }]} />
        </View>
        <View style={styles.center}>
          <Text style={styles.score}>
            {score == null ? '—' : Math.round(score)}
            <Text style={styles.percent}>%</Text>
          </Text>
          <Text style={styles.caption}>Family Ready</Text>
        </View>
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

function leftTurn(rotate: string) {
  return [{ translateX: RADIUS / 2 }, { rotate }, { translateX: -RADIUS / 2 }];
}

function rightTurn(rotate: string) {
  return [{ translateX: -RADIUS / 2 }, { rotate }, { translateX: RADIUS / 2 }];
}

const styles = StyleSheet.create({
  wrap: {
    width: SIZE,
    height: SIZE,
    flexShrink: 0,
  },
  track: {
    width: SIZE,
    height: SIZE,
    borderRadius: RADIUS,
    backgroundColor: stitchColors.surfaceContainerHighest,
    overflow: 'hidden',
  },
  halfClipLeft: {
    position: 'absolute',
    left: 0,
    width: RADIUS,
    height: SIZE,
    overflow: 'hidden',
  },
  halfClipRight: {
    position: 'absolute',
    left: RADIUS,
    width: RADIUS,
    height: SIZE,
    overflow: 'hidden',
  },
  leftFill: {
    position: 'absolute',
    left: RADIUS,
    width: RADIUS,
    height: SIZE,
    borderTopLeftRadius: RADIUS,
    borderBottomLeftRadius: RADIUS,
    backgroundColor: stitchColors.onTertiaryContainer,
  },
  rightFill: {
    position: 'absolute',
    left: -RADIUS,
    width: RADIUS,
    height: SIZE,
    borderTopRightRadius: RADIUS,
    borderBottomRightRadius: RADIUS,
    backgroundColor: stitchColors.onTertiaryContainer,
  },
  center: {
    position: 'absolute',
    top: STROKE,
    left: STROKE,
    width: SIZE - STROKE * 2,
    height: SIZE - STROKE * 2,
    borderRadius: (SIZE - STROKE * 2) / 2,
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
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 0.5,
    fontWeight: '700',
    color: stitchColors.onSurfaceVariant,
    textTransform: 'uppercase',
  },
});
