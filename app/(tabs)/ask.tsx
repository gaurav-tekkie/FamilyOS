import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useFonts } from 'expo-font';
import { useFocusEffect } from 'expo-router';

import { AnswerCard } from '@/components/ask/AnswerCard';
import { AskTopicChips } from '@/components/ask/AskTopicChips';
import { EmergencyButton } from '@/components/ask/EmergencyButton';
import { FamilyRecords } from '@/components/ask/FamilyRecords';
import { QueryCard } from '@/components/ask/QueryCard';
import { RelatedQuestions } from '@/components/ask/RelatedQuestions';
import { StitchHeader } from '@/components/stitch/StitchHeader';
import { ScreenNotice } from '@/components/ui/ScreenNotice';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { askFamily, type AskCitation, type AskResult } from '@/lib/ai/api';
import { vaultGroupForTopic, type AskTopicId } from '@/lib/ai/topics';
import { openVaultGroup } from '@/lib/ai/open-citation';
import { authErrorMessage } from '@/lib/auth/errors';
import * as dashboardApi from '@/lib/dashboard/api';
import { useTabScroll } from '@/lib/navigation/tab-scroll';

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
        <AskTopicChips
          activeId={activeTopic}
          onSelect={(topic) => {
            setActiveTopic(topic.id);
            void submit(topic.prompt, topic.id);
          }}
        />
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
});
