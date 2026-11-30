import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { VaultMetric } from '@/lib/dashboard/types';

const ICONS: Record<string, { ios: SFSymbol; android: AndroidSymbol; background: string; color: string }> = {
  bank: { ios: 'building.columns', android: 'account_balance', background: stitchColors.surfaceContainer, color: stitchColors.primary },
  insurance: { ios: 'checkmark.shield', android: 'verified_user', background: stitchColors.secondaryFixed, color: stitchColors.secondary },
  property: { ios: 'house', android: 'real_estate_agent', background: stitchColors.surfaceContainer, color: stitchColors.primary },
  vehicles: { ios: 'car', android: 'directions_car', background: stitchColors.surfaceContainer, color: stitchColors.primary },
  identity: { ios: 'person.text.rectangle', android: 'badge', background: stitchColors.surfaceContainer, color: stitchColors.primary },
  legal: { ios: 'doc.text', android: 'gavel', background: stitchColors.surfaceContainer, color: stitchColors.primary },
  medical: { ios: 'cross.case', android: 'medical_services', background: stitchColors.surfaceContainer, color: stitchColors.primary },
  education: { ios: 'graduationcap', android: 'school', background: stitchColors.surfaceContainer, color: stitchColors.primary },
  keys: { ios: 'key', android: 'key', background: stitchColors.surfaceContainerHigh, color: stitchColors.primary },
  other: { ios: 'icloud', android: 'cloud_sync', background: stitchColors.surfaceContainer, color: stitchColors.primary },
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
        const statusColor = attention ? stitchColors.secondary : stitchColors.onTertiaryContainer;
        const selected = item.id === selectedId;
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onOpen(item)}
            style={({ pressed }) => [styles.card, attention && styles.cardAttention, complete && styles.cardComplete, selected && styles.cardSelected, pressed && styles.cardPressed]}>
            <View style={styles.top}>
              <View style={[styles.icon, { backgroundColor: icon.background }]}>
                <MaterialSymbol ios={icon.ios} android={icon.android} size={18} color={icon.color} />
              </View>
              <Text style={styles.count}>{item.count}</Text>
            </View>
            <View style={styles.copy}>
              <Text style={styles.title} numberOfLines={1}>{item.title}</Text>
              <Text style={[styles.value, { color: attention ? stitchColors.secondary : stitchColors.onSurfaceVariant }]} numberOfLines={1}>
                {item.totalValue == null ? 'No value' : formatValue(item.totalValue)}
              </Text>
              <Text style={styles.detail} numberOfLines={1}>
                {item.assetCount} assets · {item.documentCount} documents
              </Text>
            </View>
            <View style={styles.footer}>
              <View style={styles.status}>
                <View style={[styles.dot, { backgroundColor: statusColor }]} />
                <Text style={[styles.statusLabel, { color: statusColor }]} numberOfLines={1}>
                  {attention ? `${item.attentionCount} need attention` : 'Current'}
                </Text>
              </View>
              <MaterialSymbol ios="arrow.right" android="arrow_forward" size={15} color={stitchColors.onSurfaceVariant} />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function formatValue(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value);
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  card: {
    width: '48%',
    flexGrow: 1,
    flexBasis: '46%',
    borderRadius: 12,
    padding: 8,
    backgroundColor: stitchColors.surfaceContainerLowest,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
    justifyContent: 'space-between',
  },
  cardAttention: {
    backgroundColor: stitchColors.errorContainer,
  },
  cardComplete: {
    backgroundColor: '#D8F8EA',
  },
  cardSelected: {
    borderWidth: 1,
    borderColor: stitchColors.secondary,
  },
  cardPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.98 }],
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '600',
    color: stitchColors.onSurface,
    backgroundColor: stitchColors.surfaceContainerHigh,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  copy: {
    marginTop: 4,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  value: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
  },
  detail: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSurfaceVariant,
    opacity: 0.8,
  },
  footer: {
    marginTop: 4,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(239, 238, 234, 0.4)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  status: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minWidth: 0,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusLabel: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
});
