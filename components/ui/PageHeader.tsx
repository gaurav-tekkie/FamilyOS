import { StyleSheet, Text, View } from 'react-native';

import { colors, serif, spacing } from '@/constants/theme';

type PageHeaderProps = {
  kicker: string;
  title: string;
  detail: string;
};

export function PageHeader({ kicker, title, detail }: PageHeaderProps) {
  return (
    <View style={styles.wrap}>
      <Text style={styles.kicker}>{kicker}</Text>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.detail}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: spacing.xs,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  kicker: {
    color: colors.champagne,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  title: {
    ...serif,
    color: colors.ink,
    fontSize: 34,
    lineHeight: 40,
  },
  detail: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 2,
  },
});
