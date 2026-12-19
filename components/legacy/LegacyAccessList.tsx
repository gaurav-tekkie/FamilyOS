import { Pressable, StyleSheet, Text, View } from 'react-native';

import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { LegacyCatalogItem, RecipientCatalog, RecipientPerson } from '@/lib/legacy/api';

const STATUS_LABEL: Record<LegacyCatalogItem['status'], string> = {
  needs_recipient: 'Needs recipient',
  ready: 'Ready',
  verification_pending: 'Verification pending',
  released: 'Released',
  cancelled: 'Not shared',
};

type LegacyAccessListProps = {
  catalog: RecipientCatalog | null;
  onEdit: (item: LegacyCatalogItem) => void;
  onRemove: (item: LegacyCatalogItem) => void;
};

export function LegacyAccessList({ catalog, onEdit, onRemove }: LegacyAccessListProps) {
  if (!catalog?.canManage) return null;
  return (
    <View style={styles.section}>
      <Text style={styles.heading}>Who Can Access What</Text>
      <Text style={styles.support}>Choose who can receive each Legacy item if your release plan is verified.</Text>
      <Text style={styles.support}>Choosing recipients does not share your documents now.</Text>
      {catalog.summary ? <Text style={styles.summary}>{catalog.summary}</Text> : null}
      {catalog.items.length === 0 ? <Text style={styles.support}>Private documents and secure notes you add will appear here.</Text> : null}
      {catalog.items.map((item) => {
        const names = recipientNames(item, catalog.people);
        return (
          <View key={`${item.subjectType}:${item.subjectId}`} style={styles.card}>
            <View style={styles.copy}>
              <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
              <Text style={styles.meta}>{[item.note, names, STATUS_LABEL[item.status]].filter(Boolean).join(' · ')}</Text>
            </View>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" accessibilityLabel={item.recipients.length ? `Edit recipients for ${item.title}` : `Choose recipients for ${item.title}`} onPress={() => onEdit(item)}>
                <Text style={styles.action}>{item.recipients.length ? 'Edit recipients' : 'Choose recipients'}</Text>
              </Pressable>
              {item.recipients.length > 0 ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove recipients for ${item.title}`} onPress={() => onRemove(item)}>
                  <Text style={styles.action}>Remove recipients</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function recipientNames(item: LegacyCatalogItem, people: RecipientPerson[]): string {
  if (item.recipients.length === 0) return 'Not selected';
  const names = item.recipients.map((recipient) => people.find((person) => person.memberId === recipient.memberId)?.name ?? 'Someone');
  if (names.length === 1) return names[0];
  return `${names.length} people`;
}

const styles = StyleSheet.create({
  section: { gap: 8, paddingHorizontal: 20 },
  heading: { fontFamily: stitchFontFamily, fontSize: 20, fontWeight: '700', color: stitchColors.onSurface },
  support: { fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 20, color: stitchColors.onSurfaceVariant },
  summary: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: stitchColors.onSurface },
  card: { gap: 8, padding: 14, borderRadius: 12, backgroundColor: stitchColors.surfaceContainerLow },
  copy: { gap: 4 },
  title: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: stitchColors.onSurface },
  meta: { fontFamily: stitchFontFamily, fontSize: 13, color: stitchColors.onSurfaceVariant },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  action: { fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '700', color: stitchColors.secondary },
});
