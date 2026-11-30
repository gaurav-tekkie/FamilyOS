import { StyleSheet, Text, View } from 'react-native';

import { colors, spacing } from '@/constants/theme';

type SectionTitleProps = {
  title: string;
  aside?: string;
};

export function SectionTitle({ title, aside }: SectionTitleProps) {
  return (
    <View style={styles.row}>
      <Text style={styles.title}>{title}</Text>
      {aside ? <Text style={styles.aside}>{aside}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  title: {
    color: colors.ink,
    fontSize: 18,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  aside: {
    color: colors.muted,
    fontSize: 13,
  },
});
