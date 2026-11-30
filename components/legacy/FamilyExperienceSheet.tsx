import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { ConfidentialInstruction } from '@/lib/confidential/api';
import type { LegacyBeneficiary, LegacyExecutor } from '@/lib/dashboard/types';
import type { FamilyInstruction } from '@/lib/instructions/api';
import type { LegacyReleaseRule } from '@/lib/legacy/api';

type FamilyExperienceSheetProps = {
  visible: boolean;
  onClose: () => void;
  guides: FamilyInstruction[];
  secrets: ConfidentialInstruction[];
  beneficiaries: LegacyBeneficiary[];
  executors: LegacyExecutor[];
  rule: LegacyReleaseRule | null;
};

export function FamilyExperienceSheet({ visible, onClose, guides, secrets, beneficiaries, executors, rule }: FamilyExperienceSheetProps) {
  const stages = [...guides].sort((left, right) => (left.priorityOrder ?? Number.MAX_SAFE_INTEGER) - (right.priorityOrder ?? Number.MAX_SAFE_INTEGER) || left.title.localeCompare(right.title));
  const empty = stages.length === 0 && secrets.length === 0 && beneficiaries.length === 0 && executors.length === 0 && rule == null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.header}>
            <View style={styles.copy}>
              <View style={styles.icon}>
                <MaterialSymbol ios="eye" android="preview" size={18} color={stitchColors.secondary} />
              </View>
              <View style={styles.text}>
                <Text style={styles.title}>Family unlock sequence</Text>
                <Text style={styles.subtitle}>{rule ? releaseSummary(rule) : 'No release rule saved'}</Text>
              </View>
            </View>
            <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={onClose} style={styles.close}>
              <MaterialSymbol ios="xmark" android="close" size={16} color={stitchColors.onSurfaceVariant} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content}>
            {empty ? <Text style={styles.empty}>Nothing is saved for this family yet.</Text> : null}
            <Section title="Guides" empty={stages.length === 0} emptyLabel="No guides saved">
              {stages.map((guide, index) => (
                <Item key={guide.id} title={`${index + 1}. ${guide.title}`} detail={[guide.category, guide.isActive ? 'Active' : 'Paused', guide.instructionText].filter(Boolean).join(' · ')} />
              ))}
            </Section>
            <Section title="Confidential directives" empty={secrets.length === 0} emptyLabel="No directives saved">
              {secrets.map((secret) => (
                <Item key={secret.id} title={secret.instructionTitle} detail={[secret.instructionText, secret.releaseTrigger.replace(/_/g, ' '), secret.isReleased ? 'Released' : 'Sealed'].filter(Boolean).join(' · ')} />
              ))}
            </Section>
            <Section title="Beneficiaries" empty={beneficiaries.length === 0} emptyLabel="No nominees saved">
              {beneficiaries.map((person) => (
                <Item key={person.id} title={person.name.trim() || 'Not saved yet'} detail={[person.assetName, person.relationship, person.percentageShare == null ? null : `${person.percentageShare}%`].filter(Boolean).join(' · ')} />
              ))}
            </Section>
            <Section title="Executors" empty={executors.length === 0} emptyLabel="No executors saved">
              {executors.map((member) => (
                <Item key={member.id} title={member.fullName} detail={[member.relationship, member.isVerified ? 'Verified' : 'Unverified'].filter(Boolean).join(' · ')} />
              ))}
            </Section>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Section({ title, empty, emptyLabel, children }: { title: string; empty: boolean; emptyLabel: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {empty ? <Text style={styles.empty}>{emptyLabel}</Text> : children}
    </View>
  );
}

function Item({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={styles.item}>
      <Text style={styles.itemTitle}>{title}</Text>
      {detail ? <Text style={styles.itemDetail}>{detail}</Text> : null}
    </View>
  );
}

function releaseSummary(rule: LegacyReleaseRule): string {
  const parts = [
    rule.status,
    rule.inactivityDays == null ? null : `${rule.inactivityDays} inactive days`,
    `${rule.requiredApprovals} approvals`,
    rule.ownerReleaseEnabled ? 'Owner release on' : 'Owner release off',
  ].filter(Boolean);
  return parts.join(' · ');
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  sheet: {
    maxHeight: '88%',
    padding: 20,
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderTopWidth: 1,
    borderTopColor: 'rgba(198, 198, 205, 0.3)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(198, 198, 205, 0.3)',
  },
  copy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  icon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 218, 210, 0.5)',
  },
  text: { flex: 1 },
  title: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  subtitle: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: stitchColors.onSurfaceVariant,
  },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.surfaceContainerHigh,
  },
  content: { gap: 14, paddingTop: 14, paddingBottom: 12 },
  section: { gap: 6 },
  sectionTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    fontWeight: '700',
    color: stitchColors.secondary,
  },
  empty: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    color: stitchColors.onSurfaceVariant,
  },
  item: { gap: 2 },
  itemTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  itemDetail: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSurfaceVariant,
  },
});
