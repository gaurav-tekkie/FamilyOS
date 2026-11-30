import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFonts } from 'expo-font';
import { useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AnswerCard } from '@/components/ask/AnswerCard';
import { EmergencyButton } from '@/components/ask/EmergencyButton';
import { QueryCard } from '@/components/ask/QueryCard';
import { RelatedQuestions } from '@/components/ask/RelatedQuestions';
import { StitchHeader } from '@/components/stitch/StitchHeader';
import { TopicChip } from '@/components/stitch/TopicChip';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { askFamily, type AskCitation, type AskResult } from '@/lib/ai/api';
import { ASK_TOPICS, vaultGroupForTopic, type AskTopicId } from '@/lib/ai/topics';
import { openVaultGroup } from '@/lib/ai/open-citation';
import { authErrorMessage } from '@/lib/auth/errors';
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
      <SafeAreaView edges={['top']} style={styles.header}>
        <StitchHeader title="Ask AI" />
      </SafeAreaView>
      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <View style={styles.queryGroup}>
          <View style={styles.inset}>
            <QueryCard value={query} busy={busy} onChangeText={setQuery} onSubmit={() => void submit()} />
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.topicScroll}
            contentContainerStyle={styles.topics}>
            {ASK_TOPICS.map((topic) => (
              <TopicChip
                key={topic.id}
                emoji={topic.emoji}
                label={topic.label}
                active={topic.id === activeTopic}
                onPress={() => {
                  setActiveTopic(topic.id);
                  void submit(topic.prompt, topic.id);
                }}
              />
            ))}
          </ScrollView>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <View style={styles.inset}>
          <AnswerCard
            answer={result?.answer}
            citations={result?.citations}
            onError={setError}
            onRemove={(citation) => setResult((current) => withoutCitation(current, citation))}
          />
        </View>
        <View style={styles.inset}>
          <RelatedQuestions
            topicId={activeTopic}
            onSelect={(question) => void submit(question)}
            onViewDocs={() => openVaultGroup(vaultGroupForTopic(activeTopic))}
          />
        </View>
      </ScrollView>
      <EmergencyButton />
    </View>
  );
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
    paddingTop: 4,
    paddingBottom: 88,
    gap: 24,
  },
  queryGroup: {
    gap: 10,
  },
  inset: {
    paddingHorizontal: 20,
  },
  topicScroll: {
    flexGrow: 0,
  },
  error: {
    paddingHorizontal: 20,
    fontFamily: stitchFontFamily,
    color: stitchColors.secondary,
  },
  topics: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 4,
    gap: 8,
  },
});
