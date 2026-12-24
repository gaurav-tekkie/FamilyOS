import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { ReadinessFilter } from '@/components/vault/VaultSummary';

export type VaultEntry = {
  id: string;
  kind?: 'document' | 'asset';
  assetId?: string | null;
  status: 'documented' | 'attention';
  title: string;
  meta: string;
  detail: string;
  badge: string;
  note?: string;
  shared?: boolean;
  badgeTone: 'added' | 'refreshed' | 'uploaded';
  ios: SFSymbol;
  android: AndroidSymbol;
  iconBackground: string;
  iconColor: string;
};

export const VAULT_ENTRIES: VaultEntry[] = [
  {
    id: 'sbi',
    status: 'documented',
    title: 'SBI Saving Account Added',
    meta: '••••4892',
    detail: 'Added Today • ₹4,20,000 balance',
    badge: 'Asset Added',
    badgeTone: 'added',
    ios: 'building.columns',
    android: 'account_balance',
    iconBackground: stitchColors.surfaceContainerHigh,
    iconColor: stitchColors.primary,
  },
  {
    id: 'max',
    status: 'documented',
    title: 'Max term Insurance Updated',
    meta: 'Term Life',
    detail: 'Updated Yesterday • Nominee verified',
    badge: 'Policy Refreshed',
    badgeTone: 'refreshed',
    ios: 'checkmark.shield',
    android: 'verified_user',
    iconBackground: stitchColors.secondaryFixed,
    iconColor: stitchColors.secondary,
  },
  {
    id: 'loan',
    status: 'attention',
    title: 'Home Loan Document Attached',
    meta: '#8812',
    detail: 'Deed of Trust filed • 3d ago',
    badge: 'Doc Uploaded',
    badgeTone: 'uploaded',
    ios: 'paperclip',
    android: 'attach_file',
    iconBackground: stitchColors.surfaceContainerHigh,
    iconColor: stitchColors.secondary,
  },
];

const FILTER_BADGE: Record<ReadinessFilter, { label: string; background: string; color: string }> = {
  all: {
    label: 'Showing: Accounts and files',
    background: stitchColors.surfaceContainerHigh,
    color: stitchColors.onSurface,
  },
  documented: {
    label: 'Filter: Accounts and files',
    background: stitchColors.tertiaryFixed,
    color: stitchColors.onTertiaryFixed,
  },
  attention: {
    label: 'Filter: Accounts and files needing attention',
    background: stitchColors.secondaryFixed,
    color: stitchColors.onSecondaryFixed,
  },
};

type RecentActivityProps = {
  entries: VaultEntry[];
  filter: ReadinessFilter | null;
  filterCount?: number;
  onClearFilter: () => void;
  onViewFull: () => void;
  onOpen: (entry: VaultEntry) => void;
  onShare: (entry: VaultEntry) => void;
  onNominees?: (entry: VaultEntry) => void;
  onEdit?: (entry: VaultEntry) => void;
  onArchive: (entry: VaultEntry) => void;
};

export function RecentActivity({ entries, filter, filterCount, onClearFilter, onViewFull, onOpen, onShare, onNominees, onEdit, onArchive }: RecentActivityProps) {
  const badge = filter ? FILTER_BADGE[filter] : null;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <MaterialSymbol ios="clock" android="schedule" size={18} color="#C45C26" />
          <Text style={styles.title}>Recent Activity</Text>
        </View>
        <View style={styles.actions}>
          {badge ? (
            <View style={[styles.filterBadge, { backgroundColor: badge.background }]}>
              <Text style={[styles.filterLabel, { color: badge.color }]}>
                {filterCount === undefined ? badge.label : `${badge.label} (${filterCount})`}
              </Text>
              <Pressable accessibilityLabel="Clear filter" accessibilityRole="button" onPress={onClearFilter}>
                <MaterialSymbol ios="xmark" android="close" size={14} color={badge.color} />
              </Pressable>
            </View>
          ) : null}
          <Pressable accessibilityRole="button" hitSlop={8} onPress={onViewFull} style={({ pressed }) => [styles.fullVault, pressed && styles.fullVaultPressed]}>
            <Text style={styles.fullVaultLabel}>View Full Vault</Text>
            <MaterialSymbol ios="arrow.right" android="arrow_forward" size={14} color="#C45C26" />
          </Pressable>
        </View>
      </View>
      <View style={styles.list}>
        {entries.length === 0 ? <Text style={styles.empty}>No documents in this view</Text> : null}
        {entries.map((entry) => {
          const highlighted = filter === 'documented' || filter === 'attention';
          return (
            <View
              key={entry.id}
              style={[
                styles.row,
                highlighted && entry.status === 'documented' && styles.rowDocumented,
                highlighted && entry.status === 'attention' && styles.rowAttention,
              ]}>
              <Pressable accessibilityRole="button" onPress={() => onOpen(entry)} style={styles.rowCopy}>
                <View style={[styles.icon, { backgroundColor: entry.iconBackground }]}>
                  <MaterialSymbol ios={entry.ios} android={entry.android} size={20} color={entry.iconColor} />
                </View>
                <View style={styles.text}>
                  <View style={styles.titleRow}>
                    <Text style={styles.entryTitle} numberOfLines={1}>
                      {entry.title}
                    </Text>
                    <Text
                      style={[
                        styles.badge,
                        entry.badgeTone === 'added' && styles.badgeAdded,
                        entry.badgeTone === 'refreshed' && styles.badgeRefreshed,
                        entry.badgeTone === 'uploaded' && styles.badgeUploaded,
                      ]}>
                      {entry.badge}
                    </Text>
                  </View>
                  <Text style={styles.detail} numberOfLines={1}>
                    {entry.detail}
                  </Text>
                  {entry.note ? <Text style={styles.note}>{entry.note}</Text> : null}
                </View>
              </Pressable>
              <View style={styles.trailing}>
                <Pressable
                  accessibilityLabel={entry.shared ? 'Make private' : 'Share with family'}
                  accessibilityRole="button"
                  onPress={() => onShare(entry)}
                  style={styles.archive}>
                  <MaterialSymbol ios="person.2" android="group" size={18} color={stitchColors.onSurfaceVariant} />
                </Pressable>
                {onEdit ? (
                  <Pressable
                    accessibilityLabel="Update record"
                    accessibilityRole="button"
                    onPress={() => onEdit(entry)}
                    style={styles.archive}>
                    <MaterialSymbol ios="pencil" android="edit" size={18} color={stitchColors.onSurfaceVariant} />
                  </Pressable>
                ) : null}
                {(entry.kind === 'asset' || entry.assetId) && onNominees ? (
                  <Pressable
                    accessibilityLabel="Nominees"
                    accessibilityRole="button"
                    onPress={() => onNominees(entry)}
                    style={styles.archive}>
                    <MaterialSymbol ios="person.crop.circle.badge.plus" android="person_add" size={18} color={stitchColors.onSurfaceVariant} />
                  </Pressable>
                ) : null}
                <Pressable
                  accessibilityLabel="Archive Entry"
                  accessibilityRole="button"
                  onPress={() => onArchive(entry)}
                  style={styles.archive}>
                  <MaterialSymbol ios="archivebox" android="archive" size={18} color={stitchColors.onSurfaceVariant} />
                </Pressable>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: '#1B1C1A',
  },

  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  filterBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  filterLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  fullVault: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  fullVaultPressed: {
    opacity: 0.7,
  },
  fullVaultLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '700',
    color: '#C45C26',
  },
  list: {
    gap: 10,
  },
  empty: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    color: stitchColors.onSurfaceVariant,
    paddingVertical: 12,
  },
  row: {
    gap: 8,
    minHeight: 76,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D8',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  rowDocumented: {
    borderColor: stitchColors.onTertiaryContainer,
  },
  rowAttention: {
    borderColor: stitchColors.secondary,
  },
  rowCopy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    minWidth: 0,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minWidth: 0,
  },
  entryTitle: {
    flexShrink: 1,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  meta: {
    flexShrink: 1,
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onSurfaceVariant,
  },
  detail: {
    marginTop: 2,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 14,
    color: stitchColors.onSurfaceVariant,
    opacity: 0.8,
  },
  note: {
    marginTop: 4,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSurfaceVariant,
  },
  trailing: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
  },
  badgeAdded: {
    backgroundColor: stitchColors.tertiaryFixed,
    color: stitchColors.onTertiaryFixed,
  },
  badgeRefreshed: {
    backgroundColor: 'rgba(253, 131, 103, 0.3)',
    color: stitchColors.onSecondaryContainer,
  },
  badgeUploaded: {
    backgroundColor: stitchColors.secondaryFixed,
    color: stitchColors.onSecondaryFixed,
  },
  archive: {
    padding: 8,
    borderRadius: 8,
  },
});
