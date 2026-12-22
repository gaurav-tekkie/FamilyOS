import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchFontFamily } from '@/constants/stitch';
import { questionsForTopic } from '@/lib/ai/topics';
import type { AndroidSymbol, SFSymbol } from 'expo-symbols';

type RelatedQuestionsProps = {
  topicId: string | null;
  onSelect: (question: string) => void;
  onViewDocs: () => void;
};

const PREVIEW_COUNT = 6;

const QUESTION_ICONS: { ios: SFSymbol; android: AndroidSymbol; color: string; background: string }[] = [
  { ios: 'phone.fill', android: 'call', color: '#1F7A6B', background: '#E5F3F0' },
  { ios: 'cross.case', android: 'medical_services', color: '#C45C26', background: '#FDE8DC' },
  { ios: 'checkmark.shield', android: 'verified_user', color: '#3D5A80', background: '#E8EEF6' },
  { ios: 'person.2.fill', android: 'group', color: '#1F7A6B', background: '#E5F3F0' },
  { ios: 'doc.text', android: 'description', color: '#8A6A2F', background: '#F6EFD9' },
  { ios: 'building.columns', android: 'account_balance', color: '#3D5A80', background: '#E8EEF6' },
];

export function RelatedQuestions({ topicId, onSelect, onViewDocs }: RelatedQuestionsProps) {
  const questions = questionsForTopic(topicId);
  const [expanded, setExpanded] = useState(false);
  const visible = expanded || questions.length <= PREVIEW_COUNT ? questions : questions.slice(0, PREVIEW_COUNT);
  const canExpand = questions.length > PREVIEW_COUNT;

  return (
    <View style={styles.wrap}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <MaterialSymbol ios="questionmark.circle" android="help_outline" size={20} color="#C45C26" />
          <Text style={styles.headingLabel}>FAQ</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={canExpand && !expanded ? 'View all questions' : 'View documents'}
          onPress={() => {
            if (canExpand && !expanded) {
              setExpanded(true);
              return;
            }
            onViewDocs();
          }}
          style={({ pressed }) => [pressed ? styles.docsPressed : null]}>
          <Text style={styles.docs}>{canExpand && !expanded ? 'View All' : 'View Docs'}</Text>
        </Pressable>
      </View>
      <View style={styles.list}>
        {visible.map((question, index) => {
          const icon = QUESTION_ICONS[index % QUESTION_ICONS.length];
          return (
            <Pressable
              key={question}
              accessibilityRole="button"
              onPress={() => onSelect(question)}
              style={({ pressed }) => [styles.question, index < visible.length - 1 && styles.questionBorder, pressed && styles.questionPressed]}>
              <View style={[styles.questionIcon, { backgroundColor: icon.background }]}>
                <MaterialSymbol ios={icon.ios} android={icon.android} size={16} color={icon.color} />
              </View>
              <Text style={styles.questionText}>{question}</Text>
              <MaterialSymbol ios="chevron.right" android="chevron_right" size={18} color="#8A8B86" />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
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
  headingLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: '#1B1C1A',
  },
  docs: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: '#C45C26',
  },
  docsPressed: {
    opacity: 0.7,
  },
  list: {
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E7E2D8',
    overflow: 'hidden',
  },
  question: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  questionBorder: {
    borderBottomWidth: 1,
    borderBottomColor: '#EFECE6',
  },
  questionPressed: {
    backgroundColor: '#F5F3EF',
  },
  questionIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questionText: {
    flex: 1,
    minWidth: 0,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    color: '#1B1C1A',
  },
});
