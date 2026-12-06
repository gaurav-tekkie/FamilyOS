import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LegacySectionHelp } from '@/components/legacy/LegacySectionHelp';
import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { LegacyReleaseRule } from '@/lib/legacy/api';
import { SHARING_CHOICE_DEFS, sharingChoiceActive, sharingChoiceSummary } from '@/lib/legacy/ux';

const EMERALD = '#059669';

type ReleaseConditionsProps = {
  rule: LegacyReleaseRule | null;
  onEdit: () => void;
};

export function ReleaseConditions({ rule, onEdit }: ReleaseConditionsProps) {
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.headingBlock}>
          <View style={styles.heading}>
            <MaterialSymbol ios="checkmark.shield" android="verified_user" size={18} color={stitchColors.onTertiaryContainer} />
            <Text style={styles.title}>Information Sharing Rules</Text>
            <LegacySectionHelp
              accessibilityLabel="Help about information sharing rules"
              title="Information Sharing Rules"
              message="Choose how information becomes available. You can combine options that fit your family."
            />
          </View>
          <Text style={styles.intro}>Choose how information becomes available.</Text>
        </View>
        <Pressable accessibilityLabel="Edit information sharing rules" accessibilityRole="button" onPress={onEdit} hitSlop={4}>
          <Text style={styles.editLink}>Edit</Text>
        </Pressable>
      </View>
      {!rule ? (
        <Text style={styles.notSetBanner}>No sharing preferences saved yet. Tap Edit to choose what fits your family.</Text>
      ) : null}
      <View style={styles.choices}>
        {SHARING_CHOICE_DEFS.map((choice) => {
          const active = sharingChoiceActive(choice.id, rule);
          const summary = rule ? sharingChoiceSummary(choice.id, rule) : null;
          return (
            <View key={choice.id} style={[styles.choice, active && styles.choiceActive]}>
              <View style={styles.choiceHeader}>
                <MaterialSymbol
                  ios={active ? 'checkmark.circle.fill' : 'circle'}
                  android={active ? 'check_circle' : 'radio_button_unchecked'}
                  size={20}
                  color={active ? EMERALD : stitchColors.outlineVariant}
                />
                <Text style={styles.choiceTitle}>{choice.title}</Text>
                <LegacySectionHelp
                  accessibilityLabel={`Help: ${choice.title}`}
                  title={choice.helpTitle}
                  message={choice.helpMessage}
                />
              </View>
              <Text style={styles.choiceExplanation}>{choice.explanation}</Text>
              {rule ? (
                <Text style={[styles.choiceState, active && styles.choiceStateActive]}>
                  {active && summary ? summary : active ? 'Included in your plan' : 'Not selected'}
                </Text>
              ) : (
                <Text style={styles.choiceState}>Not chosen yet</Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 12,
    padding: 16,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: 'rgba(234, 232, 228, 0.4)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  headingBlock: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  intro: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onSurfaceVariant,
  },
  editLink: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: stitchColors.secondary,
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  notSetBanner: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onSurfaceVariant,
    padding: 12,
    borderRadius: 10,
    backgroundColor: stitchColors.surfaceContainerLow,
  },
  choices: {
    gap: 10,
  },
  choice: {
    gap: 6,
    padding: 12,
    borderRadius: 10,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: 'rgba(234, 232, 228, 0.5)',
  },
  choiceActive: {
    borderColor: 'rgba(0, 150, 104, 0.35)',
    backgroundColor: 'rgba(0, 150, 104, 0.06)',
  },
  choiceHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  choiceTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  choiceExplanation: {
    marginLeft: 28,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 17,
    color: stitchColors.onSurfaceVariant,
  },
  choiceState: {
    marginLeft: 28,
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: stitchColors.onSurfaceVariant,
  },
  choiceStateActive: {
    color: stitchColors.onTertiaryContainer,
  },
});