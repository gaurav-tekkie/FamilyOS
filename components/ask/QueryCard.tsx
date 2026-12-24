import { Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';

const TEAL = '#0B4D47';

type QueryCardProps = {
  value: string;
  busy?: boolean;
  onChangeText: (value: string) => void;
  onSubmit: () => void;
};

export function QueryCard({ value, busy, onChangeText, onSubmit }: QueryCardProps) {
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.copy}>
          <View style={styles.brand}>
            <MaterialSymbol ios="sparkles" android="auto_awesome" size={20} color="#C45C26" />
            <Text style={styles.brandLabel}>Ask Family AI</Text>
          </View>
          <Text style={styles.detail}>Find information from your family records, contacts, and documents in seconds.</Text>
        </View>
        {wide ? (
          <View style={styles.art}>
            <MaterialSymbol ios="doc.text" android="description" size={36} color="#7BC4A8" />
            <View style={styles.artCard}>
              <MaterialSymbol ios="rectangle.stack" android="layers" size={22} color="#E8A15A" />
            </View>
          </View>
        ) : null}
      </View>
      <View style={styles.search}>
        <View style={styles.field}>
          <MaterialSymbol ios="magnifyingglass" android="search" size={26} color="#8A8B86" />
          <TextInput
            accessibilityLabel="Search family records"
            placeholder="Ask a question about family records"
            placeholderTextColor="#8A8B86"
            value={value}
            onChangeText={onChangeText}
            onSubmitEditing={onSubmit}
            returnKeyType="search"
            submitBehavior="submit"
            multiline
            numberOfLines={2}
            textAlignVertical="center"
            style={styles.input}
            underlineColorAndroid="transparent"
          />
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={busy || !value.trim()}
          onPress={onSubmit}
          style={[styles.ask, (busy || !value.trim()) && styles.askDisabled]}>
          <Text style={styles.askLabel}>{busy ? 'Asking...' : 'Ask AI'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    backgroundColor: '#E5F3F0',
    padding: 16,
    gap: 14,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 24,
    lineHeight: 30,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  detail: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    color: '#3D4F4B',
  },
  art: {
    width: 64,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  artCard: {
    position: 'absolute',
    right: 0,
    bottom: 0,
  },
  search: {
    gap: 10,
    padding: 12,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
  },
  field: {
    width: '100%',
    minHeight: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 8,
  },
  input: {
    flex: 1,
    width: '100%',
    minHeight: 96,
    fontFamily: stitchFontFamily,
    fontSize: 16,
    lineHeight: 22,
    color: '#1B1C1A',
    paddingVertical: 16,
    margin: 0,
  },
  ask: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    backgroundColor: TEAL,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  askDisabled: {
    opacity: 0.55,
  },
  askLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
