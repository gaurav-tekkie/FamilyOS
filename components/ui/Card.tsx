import { StyleSheet, View, type ViewStyle } from 'react-native';

import { cardShadow, colors, spacing } from '@/constants/theme';

type CardProps = {
  children: React.ReactNode;
  tone?: 'light' | 'teal';
  style?: ViewStyle;
};

export function Card({ children, tone = 'light', style }: CardProps) {
  return <View style={[styles.base, tone === 'teal' ? styles.teal : styles.light, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    borderRadius: 20,
    padding: spacing.lg,
    gap: spacing.md,
  },
  light: {
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...cardShadow,
  },
  teal: {
    backgroundColor: colors.teal,
  },
});
