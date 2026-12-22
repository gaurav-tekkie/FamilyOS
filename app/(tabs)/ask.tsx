import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFonts } from 'expo-font';
import { useFocusEffect } from 'expo-router';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

import { AnswerCard } from '@/components/ask/AnswerCard';
import { EmergencyButton } from '@/components/ask/EmergencyButton';
import { FamilyRecords } from '@/components/ask/FamilyRecords';
import { QueryCard } from '@/components/ask/QueryCard';
import { RelatedQuestions } from '@/components/ask/RelatedQuestions';
import { StitchHeader } from '@/components/stitch/StitchHeader';
import { ScreenNotice } from '@/components/ui/ScreenNotice';
import { TopicChip } from '@/components/stitch/TopicChip';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { askFamily, type AskCitation, type AskResult } from '@/lib/ai/api';
import { ASK_TOPICS, vaultGroupForTopic, type AskTopicId } from '@/lib/ai/topics';
import { openVaultGroup } from '@/lib/ai/open-citation';
import { authErrorMessage } from '@/lib/auth/errors';
import * as dashboardApi from '@/lib/dashboard/api';
import { useTabScroll } from '@/lib/navigation/tab-scroll';

const TOPIC_LOOK: Record<AskTopicId, { ios: SFSymbol; android: AndroidSymbol; color: string }> = {
  emergency: { ios: 'light.beacon.max', android: 'emergency', color: '#C45C26' },
  insurance: { ios: 'checkmark.shield', android: 'verified_user', color: '#C45C26' },
  will: { ios: 'doc.text', android: 'description', color: '#8A6A2F' },
  property: { ios: 'house', android: 'home', color: '#1F7A6B' },
  banking: { ios: 'building.columns', android: 'account_balance', color: '#1F7A6B' },
  school: { ios: 'graduationcap', android: 'school', color: '#C45C26' },
  pets: { ios: 'pawprint', android: 'pets', color: '#8A6A2F' },
  travel: { ios: 'airplane', android: 'flight', color: '#3D5A80' },
};

export default function AskScreen() {
  useFonts({
    PlusJakartaSans: require('@/assets/fonts/PlusJakartaSans.ttf'),
  });

  const { ref: scrollRef, onScroll } = useTabScroll('ask');
  const [activeTopic, setActiveTopic] = useState<AskTopicId | null>(null);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<AskResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState<{ query: string; topic: AskTopicId | null } | null>(null);
  const [records, setRecords] = useState({ accounts: 0, documents: 0, profiles: 0, attention: 0, ready: false });

  useFocusEffect(useCallback(() => {
    if (!searched) return undefined;
    let active = true;
    void askFamily(searched.query, searched.topic)
      .then((next) => {
        if (active) setResult(next);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [searched]));

  useFocusEffect(useCallback(() => {
    let active = true;
    void Promise.all([dashboardApi.home(), dashboardApi.vaultMetrics()])
      .then(([home, metrics]) => {
        if (!active) return;
        setRecords({
          accounts: metrics.reduce((sum, metric) => sum + metric.assetCount, 0),
          documents: metrics.reduce((sum, metric) => sum + metric.documentCount, 0),
          profiles: home.summary.memberCount,
          attention: metrics.reduce((sum, metric) => sum + metric.attentionCount, 0),
          ready: true,
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []));

  async function submit(nextQuery = query, topic = activeTopic) {
    const trimmed = nextQuery.trim();
    if (!trimmed) return;
    setQuery(trimmed);
    setBusy(true);
    setError(null);
    try {
      setSearched({ query: trimmed, topic });
      setResult(await askFamily(trimmed, topic));
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not search family records'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <StitchHeader title="Ask AI" />
      </View>
      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.inset}>
          <QueryCard value={query} busy={busy} onChangeText={setQuery} onSubmit={() => void submit()} />
        </View>
        <View style={styles.topicsBlock}>
          <View style={styles.topicsHeading}>
            <Text style={styles.sectionTitle}>Browse by Topic</Text>
          </View>
          <View style={styles.topics}>
            {ASK_TOPICS.map((topic) => (
              <TopicChip
                key={topic.id}
                ios={TOPIC_LOOK[topic.id].ios}
                android={TOPIC_LOOK[topic.id].android}
                color={TOPIC_LOOK[topic.id].color}
                label={topic.label}
                active={topic.id === activeTopic}
                onPress={() => {
                  setActiveTopic(topic.id);
                  void submit(topic.prompt, topic.id);
                }}
              />
            ))}
          </View>
        </View>
        {result ? (
          <View style={styles.inset}>
            <AnswerCard
              answer={result.answer}
              citations={result.citations}
              onError={setError}
              onRemove={(citation) => setResult((current) => withoutCitation(current, citation))}
            />
          </View>
        ) : null}
        <View style={styles.inset}>
          <FamilyRecords
            accounts={result ? countCitations(result.citations, ['ASSET', 'LEGACY', 'READINESS']) : records.accounts}
            documents={result ? countCitations(result.citations, ['DOCUMENT', 'INSTRUCTION']) : records.documents}
            profiles={result ? countCitations(result.citations, ['FAMILY_MEMBER', 'EMERGENCY_CONTACT']) : records.profiles}
            attention={records.attention}
            ready={result ? true : records.ready}
            searched={Boolean(result)}
            onViewVault={() => openVaultGroup(vaultGroupForTopic(activeTopic))}
          />
        </View>
        <View style={styles.inset}>
          <RelatedQuestions
            key={activeTopic ?? 'all'}
            topicId={activeTopic}
            onSelect={(question) => void submit(question, activeTopic)}
            onViewDocs={() => openVaultGroup(vaultGroupForTopic(activeTopic))}
          />
        </View>
      </ScrollView>
      <EmergencyButton />
      {error ? <ScreenNotice message={error} onDismiss={() => setError(null)} bottom={76} /> : null}
    </View>
  );
}

function countCitations(citations: AskCitation[], entityTypes: AskCitation['entityType'][]): number {
  return citations.filter((citation) => entityTypes.includes(citation.entityType)).length;
}

function withoutCitation(result: AskResult | null, citation: AskCitation): AskResult | null {
  if (!result) return result;
  const citations = result.citations.filter((item) => item.entityType !== citation.entityType || item.entityId !== citation.entityId);
  return {
    ...result,
    citations,
    answer: citations.length
      ? `Found ${citations.length} family record${citations.length === 1 ? '' : 's'}.`
      : 'That record was removed and is no longer in the family records.',
  };
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: stitchColors.surface,
  },
  header: {
    backgroundColor: stitchColors.surface,
    zIndex: 2,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingTop: 12,
    paddingBottom: 120,
    gap: 20,
  },
  inset: {
    paddingHorizontal: 20,
  },
  error: {
    paddingHorizontal: 20,
    fontFamily: stitchFontFamily,
    color: stitchColors.secondary,
  },
  topicsBlock: {
    gap: 10,
  },
  topicsHeading: {
    paddingHorizontal: 20,
  },
  sectionTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  topics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 4,
    gap: 8,
  },
});
