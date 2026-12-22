import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';

type FamilyRecordsProps = {
  accounts: number;
  documents: number;
  profiles: number;
  attention: number;
  ready: boolean;
  searched?: boolean;
  onViewVault: () => void;
};

export function FamilyRecords({ accounts, documents, profiles, attention, ready, searched, onViewVault }: FamilyRecordsProps) {
  const upToDate = ready && attention === 0;
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <View style={styles.icon}>
            <MaterialSymbol ios="square.stack.3d.up" android="layers" size={18} color="#0B4D47" />
          </View>
          <View style={styles.copy}>
            <Text style={styles.title}>Family Records</Text>
            <Text style={styles.detail}>
              {searched
                ? 'Counts from the current search.'
                : 'Search the records, contacts, and documents saved for this family.'}
            </Text>
          </View>
        </View>
        {ready && !searched ? (
          <View style={[styles.badge, upToDate ? styles.badgeOk : styles.badgeWarn]}>
            <MaterialSymbol
              ios={upToDate ? 'checkmark.circle.fill' : 'exclamationmark.circle'}
              android={upToDate ? 'check_circle' : 'error'}
              size={14}
              color={upToDate ? '#1F7A6B' : '#C45C26'}
            />
            <Text style={[styles.badgeLabel, upToDate ? styles.badgeOkLabel : styles.badgeWarnLabel]}>
              {upToDate ? 'Up to date' : 'Needs attention'}
            </Text>
          </View>
        ) : null}
      </View>
      <View style={styles.metrics}>
        <View style={styles.metric}>
          <MaterialSymbol ios="doc.text" android="description" size={18} color="#1F7A6B" />
          <Text style={styles.value}>{ready ? accounts : '—'}</Text>
          <Text style={styles.metricLabel}>Accounts & Records</Text>
        </View>
        <View style={styles.metric}>
          <MaterialSymbol ios="doc.text" android="folder" size={18} color="#C45C26" />
          <Text style={styles.value}>{ready ? documents : '—'}</Text>
          <Text style={styles.metricLabel}>Documents</Text>
        </View>
        <View style={styles.metric}>
          <MaterialSymbol ios="person.2.fill" android="group" size={18} color="#1F7A6B" />
          <Text style={styles.value}>{ready ? profiles : '—'}</Text>
          <Text style={styles.metricLabel}>Family Profiles</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={onViewVault} style={styles.vault}>
          <MaterialSymbol ios="folder" android="folder" size={16} color="#C45C26" />
          <Text style={styles.vaultLabel}>View Vault</Text>
          <MaterialSymbol ios="chevron.right" android="chevron_right" size={16} color="#C45C26" />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 14,
    padding: 16,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D8',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  heading: {
    flex: 1,
    minWidth: 180,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E5F3F0',
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  detail: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: '#5C534C',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeOk: {
    backgroundColor: '#E5F3F0',
  },
  badgeWarn: {
    backgroundColor: '#FDE8DC',
  },
  badgeLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
  },
  badgeOkLabel: {
    color: '#1F7A6B',
  },
  badgeWarnLabel: {
    color: '#C45C26',
  },
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 12,
  },
  metric: {
    minWidth: 88,
    flexGrow: 1,
    gap: 2,
  },
  value: {
    fontFamily: stitchFontFamily,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  metricLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: '#5C534C',
  },
  vault: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#FDE8DC',
  },
  vaultLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: '#C45C26',
  },
});
