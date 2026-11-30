import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchCard, stitchColors, stitchFontFamily } from '@/constants/stitch';

type QueryCardProps = {
  value: string;
  busy?: boolean;
  onChangeText: (value: string) => void;
  onSubmit: () => void;
};

export function QueryCard({ value, busy, onChangeText, onSubmit }: QueryCardProps) {
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.brand}>
          <MaterialSymbol ios="sparkles" android="auto_awesome" size={18} color={stitchColors.secondary} />
          <Text style={styles.brandLabel}>Ask Family AI</Text>
        </View>
      </View>
      <TextInput
        accessibilityLabel="Search family records"
        placeholder="Search family records, contacts, and documents"
        placeholderTextColor={stitchColors.onSurfaceVariant}
        value={value}
        onChangeText={onChangeText}
        multiline
        style={styles.input}
        underlineColorAndroid="transparent"
      />
      <View style={styles.footer}>
        <Pressable accessibilityRole="button" disabled={busy || !value.trim()} onPress={onSubmit} style={styles.ask}>
          <Text style={styles.askLabel}>{busy ? 'Searching...' : 'Search'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...stitchCard,
    padding: 14,
    gap: 10,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  brandLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.55,
    fontWeight: '600',
    color: stitchColors.onSurface,
    textTransform: 'uppercase',
  },
  input: {
    fontFamily: stitchFontFamily,
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '600',
    color: stitchColors.onSurface,
    width: '100%',
    paddingVertical: 8,
    paddingHorizontal: 0,
    margin: 0,
    minHeight: 96,
    textAlignVertical: 'top',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: stitchColors.surfaceContainer,
  },
  ask: {
    borderRadius: 999,
    backgroundColor: stitchColors.primaryContainer,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  askLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    fontWeight: '700',
    color: stitchColors.onPrimary,
  },
});
