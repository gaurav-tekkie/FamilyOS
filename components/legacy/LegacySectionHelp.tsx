import { Alert, Pressable, StyleSheet } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors } from '@/constants/stitch';

type LegacySectionHelpProps = {
  accessibilityLabel: string;
  title: string;
  message: string;
};

export function LegacySectionHelp({ accessibilityLabel, title, message }: LegacySectionHelpProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      onPress={() => Alert.alert(title, message)}
      style={styles.hit}>
      <MaterialSymbol ios="info.circle" android="info" size={16} color={stitchColors.onSurfaceVariant} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: {
    padding: 2,
  },
});