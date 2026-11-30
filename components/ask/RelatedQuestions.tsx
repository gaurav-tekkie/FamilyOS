import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily, stitchOutline } from '@/constants/stitch';
import { questionsForTopic } from '@/lib/ai/topics';

type RelatedQuestionsProps = {
  topicId: string | null;
  onSelect: (question: string) => void;
  onViewDocs: () => void;
};

export function RelatedQuestions({ topicId, onSelect, onViewDocs }: RelatedQuestionsProps) {
  const questions = questionsForTopic(topicId);

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <MaterialSymbol ios="questionmark.circle" android="help_outline" size={16} color={stitchColors.secondary} />
          <Text style={styles.headingLabel}>Related Questions</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="View documents" onPress={onViewDocs} style={({ pressed }) => [pressed ? styles.docsPressed : null]}>
          <Text style={styles.docs}>View Docs &gt;</Text>
        </Pressable>
      </View>
      <View style={styles.list}>
        {questions.map((question) => (
          <Pressable
            key={question}
            accessibilityRole="button"
            onPress={() => onSelect(question)}
            style={({ pressed }) => [styles.question, pressed && styles.questionPressed]}>
            <Text style={styles.questionText}>{question}</Text>
            <MaterialSymbol
              ios="chevron.right"
              android="chevron_right"
              size={16}
              color={stitchColors.onSurfaceVariant}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    gap: 8,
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
    fontWeight: '600',
    color: stitchColors.onSurface,
    textTransform: 'uppercase',
  },
  docs: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    color: stitchColors.secondary,
  },
  docsPressed: {
    opacity: 0.7,
  },
  list: {
    gap: 8,
  },
  question: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    padding: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: stitchOutline(0.25),
  },
  questionPressed: {
    backgroundColor: stitchColors.surfaceContainerLow,
  },
  questionText: {
    flex: 1,
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '500',
    color: stitchColors.onSurface,
  },
});
