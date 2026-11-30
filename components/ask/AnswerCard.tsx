import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { StatusBadge } from '@/components/stitch/StatusBadge';
import { VerifiedMeta } from '@/components/stitch/VerifiedMeta';
import { stitchCard, stitchColors, stitchFontFamily, stitchOutline } from '@/constants/stitch';
import type { AskCitation } from '@/lib/ai/api';
import { MissingRecordError, openCitation } from '@/lib/ai/open-citation';
import { authErrorMessage } from '@/lib/auth/errors';
import { dial, dialable } from '@/lib/phone/dial';

export function AnswerCard({
  answer,
  citations,
  onError,
  onRemove,
}: {
  answer?: string | null;
  citations?: AskCitation[];
  onError?: (message: string) => void;
  onRemove?: (citation: AskCitation) => void;
}) {
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [helpful, setHelpful] = useState(false);
  const records = (citations ?? []).filter((citation) => citation.title?.trim() || citation.detail?.trim());
  const summary = answer ?? 'Search the records, contacts, and documents saved for this family.';

  async function copyAnswer() {
    const lines = [summary, ...records.map((citation) => [citation.title, citation.detail].filter(Boolean).join(' — '))];
    await Clipboard.setStringAsync(lines.filter(Boolean).join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  async function view(citation: AskCitation) {
    setOpeningId(citation.entityId);
    try {
      await openCitation(citation);
    } catch (cause) {
      if (cause instanceof MissingRecordError) onRemove?.(citation);
      onError?.(authErrorMessage(cause, 'Could not open this record'));
    } finally {
      setOpeningId(null);
    }
  }

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <MaterialSymbol
            ios="checkmark.circle.fill"
            android="check_circle"
            size={18}
            color={stitchColors.onTertiaryContainer}
          />
          <Text style={styles.headingLabel}>Family records</Text>
        </View>
        <StatusBadge label={answer ? 'From your vault' : 'Waiting'} dot />
      </View>

      <View style={styles.body}>
        <Text style={styles.intro}>{summary}</Text>
        {records.map((citation) => (
          <View key={`${citation.entityType}-${citation.entityId}`} style={styles.record}>
            <View style={styles.recordCopy}>
              <Text style={styles.lead} numberOfLines={4}>{citation.detail ?? citation.entityType.replace(/_/g, ' ')}</Text>
              <Text style={styles.title} numberOfLines={2}>{citation.title}</Text>
            </View>
            <View style={styles.actions}>
              {dialable(citation.phone) ? (
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={`Call ${citation.title}`}
                  onPress={() => dial(citation.phone)}
                  style={({ pressed }) => [styles.callButton, pressed && styles.callPressed]}>
                  <MaterialSymbol ios="phone.fill" android="call" size={14} color={stitchColors.onTertiary} />
                  <Text style={styles.callLabel}>Call</Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`View ${citation.title}`}
                disabled={openingId === citation.entityId}
                onPress={() => void view(citation)}
                style={({ pressed }) => [styles.viewButton, pressed && styles.viewPressed]}>
                <Text style={styles.viewLabel}>{openingId === citation.entityId ? 'Opening' : 'View'}</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.footer}>
        <VerifiedMeta
          size="compact"
          ageColor={stitchColors.onSurfaceVariant}
          verified={records.length ? `${records.length} saved records` : 'No records yet'}
          copied={copied}
          helpful={helpful}
          onCopy={() => void copyAnswer()}
          onHelpful={() => setHelpful((current) => !current)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    ...stitchCard,
    padding: 12,
    gap: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: stitchColors.surfaceContainer,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  headingLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.55,
    fontWeight: '700',
    color: stitchColors.onSurface,
    textTransform: 'uppercase',
  },
  body: {
    gap: 8,
  },
  intro: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 19,
    fontWeight: '500',
    color: stitchColors.onSurface,
  },
  record: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: 'rgba(245, 243, 239, 0.6)',
    borderWidth: 1,
    borderColor: stitchOutline(0.2),
  },
  recordCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  lead: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
    textTransform: 'capitalize',
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footer: {
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: stitchColors.surfaceContainer,
  },
  viewButton: {
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: stitchColors.surfaceContainer,
    borderWidth: 1,
    borderColor: stitchOutline(0.3),
  },
  viewPressed: {
    backgroundColor: stitchColors.surfaceContainerHigh,
  },
  viewLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  callButton: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: stitchColors.onTertiaryContainer,
  },
  callPressed: {
    opacity: 0.9,
  },
  callLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: stitchColors.onTertiary,
  },
});
