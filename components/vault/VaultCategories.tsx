import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';
import type { VaultMetric } from '@/lib/dashboard/types';

const TEAL = '#0B4D47';

const ICONS: Record<string, { ios: SFSymbol; android: AndroidSymbol; background: string; color: string }> = {
  bank: { ios: 'building.columns', android: 'account_balance', background: '#FDE8DC', color: '#C45C26' },
  insurance: { ios: 'checkmark.shield', android: 'verified_user', background: '#FDE8DC', color: '#C45C26' },
  property: { ios: 'house', android: 'real_estate_agent', background: '#FDE8DC', color: '#C45C26' },
  vehicles: { ios: 'car', android: 'directions_car', background: '#E5F3F0', color: TEAL },
  identity: { ios: 'person.text.rectangle', android: 'badge', background: '#E5F3F0', color: TEAL },
  legal: { ios: 'doc.text', android: 'gavel', background: '#FDE8DC', color: '#C45C26' },
  medical: { ios: 'cross.case', android: 'medical_services', background: '#FDE8DC', color: '#C45C26' },
  education: { ios: 'graduationcap', android: 'school', background: '#E5F3F0', color: TEAL },
  keys: { ios: 'key', android: 'key', background: '#FDE8DC', color: '#C45C26' },
  other: { ios: 'folder', android: 'folder', background: '#E5F3F0', color: TEAL },
};

export function VaultCategories({
  metrics,
  selectedId,
  onOpen,
}: {
  metrics: VaultMetric[];
  selectedId?: string | null;
  onOpen: (metric: VaultMetric) => void;
}) {
  return (
    <View style={styles.grid}>
      {metrics.map((item) => {
        const icon = ICONS[item.id] ?? ICONS.other;
        const attention = item.attentionCount > 0;
        const complete = item.count > 0 && !attention;
        const empty = item.count === 0;
        const selected = item.id === selectedId;
        const status = attention
          ? `${item.attentionCount} need attention`
          : empty
            ? 'Add a record'
            : 'Complete';
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onOpen(item)}
            style={({ pressed }) => [
              styles.card,
              attention && styles.cardAttention,
              complete && styles.cardComplete,
              selected && styles.cardSelected,
              pressed && styles.cardPressed,
            ]}>
            <View style={styles.top}>
              <View style={[styles.icon, { backgroundColor: icon.background }]}>
                <MaterialSymbol ios={icon.ios} android={icon.android} size={18} color={icon.color} />
              </View>
              <MaterialSymbol ios="chevron.right" android="chevron_right" size={18} color="#8A8B86" />
            </View>
            <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
            <Text style={styles.detail} numberOfLines={2}>
              {item.assetCount} {item.assetCount === 1 ? 'record' : 'records'} • {item.documentCount} {item.documentCount === 1 ? 'document' : 'documents'}
            </Text>
            <View style={styles.status}>
              <MaterialSymbol
                ios={attention ? 'exclamationmark.triangle' : 'checkmark.circle'}
                android={attention ? 'warning' : 'check_circle'}
                size={14}
                color={attention ? '#C45C26' : TEAL}
              />
              <Text style={[styles.statusLabel, attention && styles.statusAttention]} numberOfLines={1}>{status}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  card: {
    width: '48%',
    flexGrow: 1,
    minHeight: 128,
    borderRadius: 16,
    padding: 14,
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D8',
  },
  cardAttention: {
    backgroundColor: '#FFF6F1',
    borderColor: '#F3D2C2',
  },
  cardComplete: {
    backgroundColor: '#F4FBF8',
    borderColor: '#D5EBE4',
  },
  cardSelected: {
    borderColor: TEAL,
  },
  cardPressed: {
    opacity: 0.92,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  detail: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: '#45464D',
  },
  status: {
    marginTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusLabel: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: TEAL,
  },
  statusAttention: {
    color: '#C45C26',
  },
});
