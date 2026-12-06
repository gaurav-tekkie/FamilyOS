import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { LegacyNextStep } from '@/lib/legacy/ux';

const AMBER = '#B45309';
const AMBER_BG = '#FEF3C7';

type LegacyNextStepCardProps = {
  step: LegacyNextStep;
  onPress: () => void;
};

export function LegacyNextStepCard({ step, onPress }: LegacyNextStepCardProps) {
  const complete = step.action === 'complete' && !step.buttonLabel;

  return (
    <View style={[styles.card, complete && styles.cardComplete]}>
      <View style={styles.header}>
        <MaterialSymbol
          ios={complete ? 'checkmark.seal' : 'lightbulb'}
          android={complete ? 'verified' : 'lightbulb'}
          size={18}
          color={complete ? stitchColors.onTertiaryContainer : AMBER}
        />
        <Text style={styles.title}>{step.headline}</Text>
      </View>
      <Text style={styles.detail}>{step.detail}</Text>
      {step.buttonLabel ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={step.buttonLabel}
          onPress={onPress}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}>
          <Text style={styles.buttonLabel}>{step.buttonLabel}</Text>
          <MaterialSymbol ios="arrow.right" android="arrow_forward" size={14} color={stitchColors.onPrimary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 10,
    padding: 16,
    borderRadius: 16,
    backgroundColor: AMBER_BG,
    borderWidth: 1,
    borderColor: 'rgba(180, 83, 9, 0.2)',
  },
  cardComplete: {
    backgroundColor: stitchColors.surfaceContainerLow,
    borderColor: 'rgba(198, 198, 205, 0.5)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  detail: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 4,
    minHeight: 44,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: stitchColors.primaryContainer,
  },
  buttonPressed: {
    opacity: 0.9,
  },
  buttonLabel: {
    flexShrink: 1,
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: stitchColors.onPrimary,
    textAlign: 'center',
  },
});