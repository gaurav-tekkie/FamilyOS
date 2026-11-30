import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily, stitchOutline } from '@/constants/stitch';

import type { RecentDocument } from '@/lib/dashboard/types';
import { needsAttention } from '@/lib/documents/present';
import { openTabAtTop } from '@/lib/navigation/tab-scroll';
import { vaultGroupIdForDocument } from '@/lib/vault/groups';

export function FamilyEssentials({ documents }: { documents: RecentDocument[] }) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <View style={styles.check}>
            <MaterialSymbol ios="checkmark" android="check" size={16} color={stitchColors.onTertiaryFixed} />
          </View>
          <Text style={styles.title}>Recent documents</Text>
        </View>
        <Text style={styles.verified}>{documents.length}</Text>
      </View>
      <View style={styles.list}>
        {documents.length === 0 ? (
          <Text style={styles.rowTitle}>No documents yet</Text>
        ) : (
          documents.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => router.push({ pathname: '/vault-category', params: { id: vaultGroupIdForDocument(item.documentType) } })}
              style={styles.row}>
              <View style={styles.rowCopy}>
                <View style={styles.rowCheck}>
                  <MaterialSymbol
                    ios={needsAttention(item) ? 'exclamationmark.triangle' : 'checkmark'}
                    android={needsAttention(item) ? 'warning' : 'check'}
                    size={18}
                    color={needsAttention(item) ? stitchColors.secondary : stitchColors.onTertiaryFixed}
                  />
                </View>
                <Text style={styles.rowTitle} numberOfLines={1}>
                  {item.fileName}
                </Text>
              </View>
              <Text style={[styles.secured, needsAttention(item) && styles.attention]}>
                {needsAttention(item) ? 'Needs attention' : item.isSharedWithFamily ? 'Shared' : 'Private'}
              </Text>
            </Pressable>
          ))
        )}
        <Pressable
          accessibilityRole="link"
          onPress={() => {
            openTabAtTop('vault');
            router.push('/vault');
          }}
          style={({ pressed }) => [styles.vault, pressed && styles.vaultPressed]}>
          <Text style={styles.vaultLabel}>View Vault</Text>
          <MaterialSymbol ios="arrow.right" android="arrow_forward" size={16} color={stitchColors.secondary} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    padding: 16,
    gap: 16,
    backgroundColor: stitchColors.surfaceContainerLowest,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.tertiaryFixed,
  },
  rowCheck: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.tertiaryFixed,
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.09,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  verified: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.44,
    fontWeight: '700',
    color: stitchColors.onTertiaryContainer,
    backgroundColor: stitchColors.surfaceContainerLow,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  list: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 12,
    borderRadius: 8,
    backgroundColor: stitchColors.surfaceContainerLow,
  },
  rowCopy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minWidth: 0,
  },
  rowTitle: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  attention: {
    color: stitchColors.secondary,
  },
  secured: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: stitchColors.onTertiaryContainer,
    backgroundColor: stitchColors.surfaceContainerLowest,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: 'hidden',
  },
  vault: {
    marginTop: 4,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: stitchColors.surfaceContainer,
    borderWidth: 1,
    borderColor: stitchOutline(0.3),
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  vaultPressed: {
    backgroundColor: stitchColors.surfaceContainerHigh,
    transform: [{ scale: 0.98 }],
  },
  vaultLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
});
