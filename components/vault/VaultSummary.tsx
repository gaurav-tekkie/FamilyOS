import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';

const TEAL = '#0B4D47';

export type ReadinessFilter = 'all' | 'documented' | 'attention';

type VaultSummaryProps = {
  total: number;
  documented: number;
  attention: number;
  documents: number;
  privateCount: number;
  shared: number;
  retrieval: string;
  selected: ReadinessFilter | null;
  onSelect: (filter: ReadinessFilter) => void;
  onOpenRecords: () => void;
  onOpenDocuments: () => void;
  onOpenPrivate: () => void;
  onOpenShared: () => void;
  onRetrieval: () => void;
};

export function VaultSummary({
  total,
  documented,
  attention,
  documents,
  privateCount,
  shared,
  retrieval,
  selected,
  onSelect,
  onOpenRecords,
  onOpenDocuments,
  onOpenPrivate,
  onOpenShared,
  onRetrieval,
}: VaultSummaryProps) {
  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <View style={styles.intro}>
          <View style={styles.shield}>
            <MaterialSymbol ios="lock.shield" android="encrypted" size={20} color="#D7F3EC" />
          </View>
          <View style={styles.copy}>
            <Text style={styles.title}>Your Family Vault</Text>
            <Text style={styles.subtitle}>All important documents, accounts, and records in one secure place.</Text>
          </View>
        </View>
        <View style={styles.metrics}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${total} records`}
            onPress={onOpenRecords}
            style={styles.metric}>
            <MaterialSymbol ios="doc.text" android="description" size={16} color="#D7F3EC" />
            <Text style={styles.value}>{total}</Text>
            <Text style={styles.metricLabel}>Records</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${privateCount} private records`}
            onPress={onOpenPrivate}
            style={styles.metric}>
            <MaterialSymbol ios="lock" android="lock" size={16} color="#D7F3EC" />
            <Text style={styles.value}>{privateCount}</Text>
            <Text style={styles.metricLabel}>Private</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${shared} shared records`}
            onPress={onOpenShared}
            style={styles.metric}>
            <MaterialSymbol ios="person.2.fill" android="group" size={16} color="#D7F3EC" />
            <Text style={styles.value}>{shared}</Text>
            <Text style={styles.metricLabel}>Shared</Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${documents} documents`}
          onPress={onOpenDocuments}
          style={styles.documents}>
          <MaterialSymbol ios="folder" android="folder" size={14} color="#D7F3EC" />
          <Text style={styles.documentsLabel}>{documents} Documents</Text>
        </Pressable>
      </View>
      <View style={styles.filters}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: selected === 'all' || selected == null }}
          onPress={() => onSelect('all')}
          style={[styles.filter, (selected === 'all' || selected == null) && styles.filterSelected]}>
          <Text style={[styles.filterLabel, (selected === 'all' || selected == null) && styles.filterLabelSelected]}>All records</Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: selected === 'documented' }}
          onPress={() => onSelect('documented')}
          style={[styles.filter, selected === 'documented' && styles.filterSelected]}>
          <Text style={[styles.filterLabel, selected === 'documented' && styles.filterLabelSelected]}>
            {documented} Fully documented
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: selected === 'attention', disabled: attention === 0 }}
          disabled={attention === 0}
          onPress={() => onSelect('attention')}
          style={[styles.filter, selected === 'attention' && styles.filterAttention, attention === 0 && styles.filterDisabled]}>
          <Text style={[styles.filterLabel, selected === 'attention' && styles.filterLabelAttention]}>
            {attention} Needs attention
          </Text>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" onPress={onRetrieval} style={({ pressed }) => [styles.handover, pressed && styles.pressed]}>
        <View style={styles.handoverIcon}>
          <MaterialSymbol ios="person.crop.circle.badge.checkmark" android="shield_person" size={18} color={TEAL} />
        </View>
        <Text style={styles.handoverText} numberOfLines={2}>{retrieval}</Text>
        <MaterialSymbol ios="chevron.right" android="chevron_right" size={18} color={TEAL} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  card: {
    borderRadius: 20,
    backgroundColor: TEAL,
    padding: 18,
    gap: 16,
    overflow: 'hidden',
  },
  intro: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  shield: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subtitle: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: 'rgba(255,255,255,0.86)',
  },
  metrics: {
    flexDirection: 'row',
    gap: 8,
  },
  metric: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  metricSelected: {
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  value: {
    fontFamily: stitchFontFamily,
    fontSize: 24,
    lineHeight: 28,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  metricLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.86)',
    textAlign: 'center',
  },
  documents: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  documentsLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.86)',
  },
  filters: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filter: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D8',
  },
  filterSelected: {
    backgroundColor: TEAL,
    borderColor: TEAL,
  },
  filterAttention: {
    backgroundColor: '#FDE8DC',
    borderColor: '#FDE8DC',
  },
  filterDisabled: {
    opacity: 0.55,
  },
  filterLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  filterLabelSelected: {
    color: '#FFFFFF',
  },
  filterLabelAttention: {
    color: '#C45C26',
  },
  handover: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: '#E5F3F0',
  },
  pressed: {
    opacity: 0.92,
  },
  handoverIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  handoverText: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: '#1B1C1A',
  },
});
