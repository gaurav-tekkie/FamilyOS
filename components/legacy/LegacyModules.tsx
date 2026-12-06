import type { AndroidSymbol, SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { LegacySectionHelp } from '@/components/legacy/LegacySectionHelp';
import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import type { LegacyBeneficiary, LegacyExecutor } from '@/lib/dashboard/types';
import type { ConfidentialInstruction } from '@/lib/confidential/api';
import type { FamilyInstruction } from '@/lib/instructions/api';

type TabId = 'instructions' | 'confidential' | 'beneficiaries' | 'executors';

const TABS: { id: TabId; ios: SFSymbol; android: AndroidSymbol; label: string; detail: string }[] = [
  { id: 'instructions', ios: 'doc.text', android: 'description', label: 'Instructions', detail: 'Guidance' },
  { id: 'confidential', ios: 'lock', android: 'lock', label: 'Secure info', detail: 'Private' },
  { id: 'beneficiaries', ios: 'person.2', android: 'family_restroom', label: 'People', detail: 'Cared for' },
  { id: 'executors', ios: 'checkmark.shield', android: 'verified_user', label: 'Helpers', detail: 'Trusted' },
];

const EMERALD = '#059669';
const EMERALD_700 = '#047857';
const EMERALD_50 = '#ECFDF5';

type LegacyModulesProps = {
  instructions: FamilyInstruction[];
  secrets: ConfidentialInstruction[];
  beneficiaries: LegacyBeneficiary[];
  executors: LegacyExecutor[];
  onAddBeneficiary: () => void;
  onAddExecutor: () => void;
  onAddGuide: () => void;
  onEditGuide: (instruction: FamilyInstruction) => void;
  onToggleGuide: (instruction: FamilyInstruction) => void;
  onArchiveGuide: (instruction: FamilyInstruction) => void;
  armed: boolean;
  onAddSecret: () => void;
  onEditSecret: (instruction: ConfidentialInstruction) => void;
  onReleaseSecret: (instruction: ConfidentialInstruction) => void;
  onArchiveSecret: (instruction: ConfidentialInstruction) => void;
  onAuditSecret: (instruction: ConfidentialInstruction) => void;
  pendingIds: ReadonlySet<string>;
};

function EmptyState({
  title,
  examples,
  buttonLabel,
  onPress,
}: {
  title: string;
  examples: string[];
  buttonLabel: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.emptyBlock}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyExamplesLead}>Examples:</Text>
      {examples.map((line) => (
        <Text key={line} style={styles.emptyExampleLine}>
          {`• ${line}`}
        </Text>
      ))}
      <Pressable accessibilityRole="button" accessibilityLabel={buttonLabel} onPress={onPress} style={styles.emptyButton}>
        <Text style={styles.emptyButtonLabel}>{buttonLabel}</Text>
      </Pressable>
    </View>
  );
}

export function LegacyModules({
  instructions,
  secrets,
  beneficiaries,
  executors,
  onAddBeneficiary,
  onAddExecutor,
  onAddGuide,
  onEditGuide,
  onToggleGuide,
  onArchiveGuide,
  armed,
  onAddSecret,
  onEditSecret,
  onReleaseSecret,
  onArchiveSecret,
  onAuditSecret,
  pendingIds,
}: LegacyModulesProps) {
  const [tab, setTab] = useState<TabId>('instructions');

  return (
    <View style={styles.section}>
      <Text style={styles.kicker}>Details for your family</Text>
      <View accessibilityRole="tablist" style={styles.tabs}>
        {TABS.map((item) => {
          const selected = item.id === tab;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setTab(item.id)}
              style={[styles.tab, selected && styles.tabSelected]}>
              <MaterialSymbol
                ios={item.ios}
                android={item.android}
                size={20}
                color={selected ? stitchColors.onPrimary : stitchColors.onSurfaceVariant}
              />
              <Text style={[styles.tabLabel, selected && styles.tabLabelSelected]}>{item.label}</Text>
              <Text style={[styles.tabDetail, selected && styles.tabDetailSelected]}>
                {item.id === 'instructions'
                  ? `${instructions.length} saved`
                  : item.id === 'confidential'
                    ? `${secrets.length} saved`
                    : item.id === 'beneficiaries'
                      ? `${beneficiaries.length} people`
                      : item.id === 'executors'
                        ? `${executors.length} helpers`
                        : item.detail}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.panel}>
        {tab === 'instructions' ? (
          <GuidesPanel instructions={instructions} executors={executors} armed={armed} pendingIds={pendingIds} onAdd={onAddGuide} onEdit={onEditGuide} onToggle={onToggleGuide} onArchive={onArchiveGuide} />
        ) : null}
        {tab === 'confidential' ? (
          <SecretsPanel secrets={secrets} pendingIds={pendingIds} onAdd={onAddSecret} onEdit={onEditSecret} onRelease={onReleaseSecret} onArchive={onArchiveSecret} onAudit={onAuditSecret} />
        ) : null}
        {tab === 'beneficiaries' ? <BeneficiariesPanel beneficiaries={beneficiaries} onAdd={onAddBeneficiary} /> : null}
        {tab === 'executors' ? <ExecutorsPanel executors={executors} onAdd={onAddExecutor} /> : null}
      </View>
    </View>
  );
}

function instructionSteps(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return ['No details saved for this instruction yet.'];
  const lines = trimmed.split(/\n+/).map((line) => line.replace(/^\s*(?:\d+[.)]|[-•])\s*/, '').trim()).filter(Boolean);
  if (lines.length > 1) return lines;
  const numbered = trimmed.split(/\s(?=\d+[.)]\s)/).map((part) => part.replace(/^\d+[.)]\s*/, '').trim()).filter(Boolean);
  if (numbered.length > 1) return numbered;
  const sentences = splitSentences(trimmed);
  return sentences.length > 0 ? sentences : [trimmed];
}

function splitSentences(text: string): string[] {
  const parts: string[] = [];
  let current = '';
  for (const char of text) {
    current += char;
    if (char === '.' || char === '!' || char === '?') {
      const sentence = current.trim();
      if (sentence) parts.push(sentence);
      current = '';
    }
  }
  const rest = current.trim();
  if (rest) parts.push(rest);
  return parts;
}

function GuidesPanel({
  instructions,
  executors,
  armed,
  onAdd,
  onEdit,
  onToggle,
  onArchive,
  pendingIds,
}: {
  instructions: FamilyInstruction[];
  executors: LegacyExecutor[];
  armed: boolean;
  pendingIds: ReadonlySet<string>;
  onAdd: () => void;
  onEdit: (instruction: FamilyInstruction) => void;
  onToggle: (instruction: FamilyInstruction) => void;
  onArchive: (instruction: FamilyInstruction) => void;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const stages = [...instructions].sort((left, right) => (left.priorityOrder ?? 999) - (right.priorityOrder ?? 999) || left.title.localeCompare(right.title));
  const stewards = executors.map((executor) => executor.fullName).filter(Boolean);
  const ready = armed && stages.some((stage) => stage.isActive);
  return (
    <View style={styles.playbook}>
      <View style={styles.panelTitleBlock}>
        <View style={styles.panelTitleRow}>
          <Text style={styles.panelTitle}>Family Instructions</Text>
          <LegacySectionHelp
            accessibilityLabel="Help about family instructions"
            title="Family Instructions"
            message="Practical guidance for important situations."
          />
        </View>
        <Text style={styles.panelHelper}>Practical guidance for important situations.</Text>
      </View>
      {instructions.length === 0 ? (
        <EmptyState
          title="Leave practical guidance for the people you trust."
          examples={['Insurance information', 'Important contacts', 'Home responsibilities', 'Financial guidance', 'Document locations']}
          buttonLabel="Create first instruction"
          onPress={onAdd}
        />
      ) : null}
      <View style={styles.guideList}>
        {instructions.length > 0 ? (
          <Pressable accessibilityRole="button" onPress={onAdd} style={styles.addGuide}>
            <Text style={styles.addGuideLabel}>Add instruction</Text>
          </Pressable>
        ) : null}
        {instructions.map((instruction) => {
          const pending = pendingIds.has(instruction.id);
          return (
          <View key={instruction.id} style={styles.guideRow}>
            <View style={styles.guideCopy}>
              <Text style={styles.guideTitle} numberOfLines={1}>{instruction.title}</Text>
              <Text style={styles.guideMeta} numberOfLines={1}>
                {instruction.category} • {instruction.isActive ? 'Active' : 'Paused'}
              </Text>
            </View>
            <Pressable accessibilityLabel={`${instruction.isActive ? 'Pause' : 'Activate'} ${instruction.title}`} accessibilityRole="button" accessibilityState={{ disabled: pending }} disabled={pending} onPress={() => onToggle(instruction)}>
              <Text style={[styles.guideAction, pending && styles.pendingAction]}>{instruction.isActive ? 'Pause' : 'Activate'}</Text>
            </Pressable>
            <Pressable accessibilityLabel={`Archive ${instruction.title} permanently`} accessibilityRole="button" accessibilityState={{ disabled: pending }} disabled={pending} onPress={() => onArchive(instruction)}>
              <Text style={[styles.guideAction, pending && styles.pendingAction]}>Archive permanently</Text>
            </Pressable>
          </View>
          );
        })}
      </View>
      <View style={styles.playbookHeader}>
        <View style={styles.playbookHeading}>
          <View style={styles.routeIcon}>
            <MaterialSymbol
              ios="point.topleft.down.to.point.bottomright.curvepath"
              android="route"
              size={19}
              color={stitchColors.secondary}
            />
          </View>
          <View style={styles.playbookText}>
            <View style={styles.roadmapRow}>
              <Text style={styles.roadmap}>Instruction order</Text>
              <View style={styles.readyPill}>
                <View style={styles.readyDot} />
                <Text style={styles.readyLabel}>{ready ? 'Available when you choose' : 'Not shared yet'}</Text>
              </View>
            </View>
            <Text style={styles.playbookTitle}>Step-by-step for your family</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={onAdd} style={styles.customize}>
          <MaterialSymbol ios="slider.horizontal.3" android="tune" size={14} color={stitchColors.onSurface} />
          <Text style={styles.customizeLabel}>Add instruction</Text>
        </Pressable>
      </View>
      <Text style={styles.body}>
        {stages.length === 0
          ? 'Your instructions will appear here in the order your family should follow.'
          : stewards.length
            ? `Guidance for ${stewards.join(', ')}, in priority order.`
            : 'Guidance in priority order. Add a trusted helper when you are ready.'}
      </Text>
      {stages.map((stage, index) => {
        const open = openId === stage.id;
        return (
          <View key={stage.id} style={styles.phase}>
            <View style={styles.phaseTop}>
              <View style={styles.phaseMeta}>
                <Text style={index === 0 ? styles.phaseOne : styles.phaseTwo}>{`Step ${String(index + 1).padStart(2, '0')}`}</Text>
                <View style={styles.phaseTime}>
                  <MaterialSymbol ios="tag" android="tag" size={13} color={stitchColors.onSurfaceVariant} />
                  <Text style={styles.phaseTimeMuted}>{stage.category}</Text>
                </View>
              </View>
              <Text style={stage.isActive ? styles.standby : styles.pack}>{stage.isActive ? 'Active' : 'Paused'}</Text>
            </View>
            <Pressable accessibilityLabel={`Edit ${stage.title}`} accessibilityRole="button" onPress={() => onEdit(stage)} style={styles.phaseBody}>
              <View style={[styles.phaseIcon, index > 0 && styles.phaseIconDark]}>
                <MaterialSymbol ios={index === 0 ? 'house' : 'building.columns'} android={index === 0 ? 'emergency_home' : 'account_balance'} size={20} color={index === 0 ? stitchColors.secondary : stitchColors.primary} />
              </View>
              <View style={styles.phaseCopy}>
                <Text style={styles.phaseTitle} numberOfLines={1}>{stage.title}</Text>
                <Text style={styles.phaseDetail} numberOfLines={2}>{stage.instructionText || 'No details saved yet'}</Text>
              </View>
            </Pressable>
            {open ? (
              <View accessibilityRole="summary" style={styles.flow}>
                <Text style={styles.flowTitle}>What your family would follow</Text>
                {instructionSteps(stage.instructionText).map((step, stepIndex) => (
                  <View key={`${stage.id}-step-${stepIndex}`} style={styles.flowStep}>
                    <Text style={styles.flowIndex}>{stepIndex + 1}</Text>
                    <Text style={styles.flowText}>{step}</Text>
                  </View>
                ))}
              </View>
            ) : null}
            <View style={styles.phaseFooter}>
              <View style={styles.checkpoint}>
                <MaterialSymbol ios="checkmark.circle" android="check_circle" size={13} color={stage.isActive ? EMERALD : stitchColors.onSurfaceVariant} />
                <Text style={styles.checkpointLabel}>{`Priority ${stage.priorityOrder ?? index + 1}`}</Text>
              </View>
              <Pressable
                accessibilityLabel={`${open ? 'Hide steps' : 'Preview flow'} for ${stage.title}`}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                hitSlop={8}
                onPress={() => setOpenId(open ? null : stage.id)}
                style={styles.link}>
                <MaterialSymbol ios="eye" android="visibility" size={15} color={stitchColors.primary} />
                <Text style={styles.linkLabel}>{open ? 'Hide steps' : 'Preview flow'}</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
      <Pressable accessibilityRole="button" onPress={onAdd} style={styles.dashed}>
        <MaterialSymbol ios="plus.rectangle" android="add_task" size={16} color={stitchColors.onSurfaceVariant} />
        <Text style={styles.dashedLabel}>Add another instruction</Text>
      </Pressable>
    </View>
  );
}

function SecretsPanel({
  secrets,
  pendingIds,
  onAdd,
  onEdit,
  onRelease,
  onArchive,
  onAudit,
}: {
  secrets: ConfidentialInstruction[];
  pendingIds: ReadonlySet<string>;
  onAdd: () => void;
  onEdit: (instruction: ConfidentialInstruction) => void;
  onRelease: (instruction: ConfidentialInstruction) => void;
  onArchive: (instruction: ConfidentialInstruction) => void;
  onAudit: (instruction: ConfidentialInstruction) => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardHeading}>
          <View style={styles.panelTitleRow}>
            <MaterialSymbol ios="lock.shield" android="enhanced_encryption" size={18} color={stitchColors.onTertiaryContainer} />
            <Text style={styles.cardTitle}>Secure Information</Text>
            <LegacySectionHelp
              accessibilityLabel="Help about secure information"
              title="Secure Information"
              message="Sensitive information stored privately until your chosen sharing conditions are met."
            />
          </View>
          <Text style={styles.panelHelper}>Sensitive information stored privately until your chosen sharing conditions are met.</Text>
        </View>
        {secrets.length > 0 ? (
          <View style={styles.sealPill}>
            <MaterialSymbol ios="lock" android="lock" size={12} color={stitchColors.onSurfaceVariant} />
            <Text style={styles.sealLabel}>{secrets.length} saved</Text>
          </View>
        ) : null}
      </View>
      {secrets.length === 0 ? (
        <EmptyState
          title="Keep private details safe until your sharing preferences allow access."
          examples={['Account passwords', 'Safe combinations', 'Medical notes', 'Policy numbers', 'Where to find key documents']}
          buttonLabel="Add secure information"
          onPress={onAdd}
        />
      ) : (
        <Text style={styles.body}>Private notes stay hidden until your sharing preferences allow access.</Text>
      )}
      {secrets.map((secret) => {
        const pending = pendingIds.has(secret.id);
        return (
        <View key={secret.id} style={styles.person}>
          <View style={styles.personCopy}>
            <View style={styles.avatarWarm}>
              <MaterialSymbol ios="lock" android="lock" size={18} color={stitchColors.secondary} />
            </View>
            <View style={styles.personText}>
              <Text style={styles.personName} numberOfLines={1}>{secret.instructionTitle}</Text>
              <Text style={styles.personDetail} numberOfLines={2}>
                {secret.instructionText ?? 'Private until shared'} • {secret.releaseTrigger.replace(/_/g, ' ')}
              </Text>
            </View>
          </View>
          <View style={styles.personActions}>
            <Text style={styles.statusWarm}>{secret.isReleased ? 'Shared' : 'Private'}</Text>
            <Pressable accessibilityLabel={`Edit ${secret.instructionTitle}`} accessibilityRole="button" onPress={() => onEdit(secret)} style={styles.iconButton}>
              <MaterialSymbol ios="pencil" android="edit" size={16} color={stitchColors.onSurfaceVariant} />
            </Pressable>
            <Pressable accessibilityLabel={`Audit trail for ${secret.instructionTitle}`} accessibilityRole="button" onPress={() => onAudit(secret)} style={styles.iconButton}>
              <MaterialSymbol ios="list.bullet" android="history" size={16} color={stitchColors.onSurfaceVariant} />
            </Pressable>
            {secret.isReleased ? null : (
              <Pressable accessibilityLabel={`Share ${secret.instructionTitle}`} accessibilityRole="button" accessibilityState={{ disabled: pending }} disabled={pending} onPress={() => onRelease(secret)} style={[styles.iconButton, pending && styles.pendingAction]}>
                <MaterialSymbol ios="lock.open" android="lock_open" size={16} color={stitchColors.onSurfaceVariant} />
              </Pressable>
            )}
            <Pressable accessibilityLabel={`Archive ${secret.instructionTitle} permanently`} accessibilityRole="button" accessibilityState={{ disabled: pending }} disabled={pending} onPress={() => onArchive(secret)} style={[styles.iconButton, pending && styles.pendingAction]}>
              <MaterialSymbol ios="archivebox" android="archive" size={16} color={stitchColors.onSurfaceVariant} />
            </Pressable>
          </View>
        </View>
        );
      })}
      {secrets.length > 0 ? (
        <Pressable accessibilityRole="button" onPress={onAdd} style={styles.dashed}>
          <MaterialSymbol ios="plus" android="add" size={16} color={stitchColors.onSurfaceVariant} />
          <Text style={styles.dashedLabel}>Add secure information</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function SecretRow({
  ios,
  android,
  title,
  detail,
  status,
  actionIos,
  actionAndroid,
  actionLabel,
}: {
  ios: SFSymbol;
  android: AndroidSymbol;
  title: string;
  detail: string;
  status: string;
  actionIos: SFSymbol;
  actionAndroid: AndroidSymbol;
  actionLabel: string;
}) {
  return (
    <View style={styles.person}>
      <View style={styles.personCopy}>
        <View style={styles.avatarWarm}>
          <MaterialSymbol ios={ios} android={android} size={18} color={stitchColors.secondary} />
        </View>
        <View style={styles.personText}>
          <Text style={styles.personName} numberOfLines={1}>
            {title}
          </Text>
          <Text style={styles.personDetail} numberOfLines={1}>
            {detail}
          </Text>
        </View>
      </View>
      <View style={styles.personActions}>
        <Text style={styles.statusWarm}>{status}</Text>
        <Pressable accessibilityLabel={actionLabel} accessibilityRole="button" style={styles.iconButton}>
          <MaterialSymbol ios={actionIos} android={actionAndroid} size={16} color={stitchColors.onSurfaceVariant} />
        </Pressable>
      </View>
    </View>
  );
}

function BeneficiariesPanel({ beneficiaries, onAdd }: { beneficiaries: LegacyBeneficiary[]; onAdd: () => void }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardHeading}>
          <View style={styles.panelTitleRow}>
            <MaterialSymbol
              ios="figure.2.and.child.holdinghands"
              android="diversity_1"
              size={18}
              color={stitchColors.onTertiaryContainer}
            />
            <Text style={styles.cardTitle}>People You Care For</Text>
            <LegacySectionHelp
              accessibilityLabel="Help about people you care for"
              title="People You Care For"
              message="Individuals who may benefit from the guidance and information you leave behind."
            />
          </View>
          <Text style={styles.panelHelper}>Individuals who may benefit from the guidance and information you leave behind.</Text>
        </View>
        {beneficiaries.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Add person" onPress={onAdd} style={styles.outlinePill}>
            <MaterialSymbol ios="person.crop.circle.badge.plus" android="person_add" size={14} color={stitchColors.secondary} />
            <Text style={styles.outlinePillLabel}>Add person</Text>
          </Pressable>
        ) : null}
      </View>
      {beneficiaries.length === 0 ? (
        <EmptyState
          title="Name the people who matter on your family records."
          examples={['Partner or spouse', 'Children', 'A parent you support', 'A close friend', 'Extended family']}
          buttonLabel="Add someone you care for"
          onPress={onAdd}
        />
      ) : (
        <Text style={styles.body}>People named on your records, with the share saved for each person.</Text>
      )}
      {beneficiaries.map((person) => (
        <Heir
          key={person.id}
          initials={initials(person.name)}
          name={person.name.trim() || 'Not saved yet'}
          relation={person.relationship ? `(${label(person.relationship)})` : ''}
          relationTone={person.relationship === 'SPOUSE' ? 'hot' : 'muted'}
          detail={person.assetName}
          share={person.percentageShare == null ? 'Share unset' : `${person.percentageShare}% Share`}
          shareTone={person.percentageShare != null && person.percentageShare >= 50 ? 'green' : 'plain'}
        />
      ))}
    </View>
  );
}

function Heir({
  initials,
  name,
  relation,
  relationTone,
  detail,
  share,
  shareTone,
}: {
  initials: string;
  name: string;
  relation: string;
  relationTone: 'hot' | 'muted';
  detail: string;
  share: string;
  shareTone: 'green' | 'plain';
}) {
  return (
    <View style={styles.person}>
      <View style={styles.personCopy}>
        <View style={styles.initials}>
          <Text style={styles.initialsLabel}>{initials}</Text>
        </View>
        <View style={styles.personText}>
          <View style={styles.nameRow}>
            <Text style={styles.personName} numberOfLines={1}>
              {name}
            </Text>
            <Text style={relationTone === 'hot' ? styles.relationHot : styles.relationMuted}>{relation}</Text>
          </View>
          <Text style={styles.personDetail} numberOfLines={1}>
            {detail}
          </Text>
        </View>
      </View>
      <View style={styles.personActions}>
        <Text style={shareTone === 'green' ? styles.shareGreen : styles.sharePlain}>{share}</Text>
      </View>
    </View>
  );
}

function ExecutorsPanel({ executors, onAdd }: { executors: LegacyExecutor[]; onAdd: () => void }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardHeading}>
          <View style={styles.panelTitleRow}>
            <MaterialSymbol ios="checkmark.shield" android="verified_user" size={18} color={stitchColors.onTertiaryContainer} />
            <Text style={styles.cardTitle}>Trusted Helpers</Text>
            <LegacySectionHelp
              accessibilityLabel="Help about trusted helpers"
              title="Trusted Helpers"
              message="People you choose who can assist your family according to your sharing preferences."
            />
          </View>
          <Text style={styles.panelHelper}>People you choose who can assist your family according to your sharing preferences.</Text>
        </View>
      </View>
      {executors.length === 0 ? (
        <EmptyState
          title="Choose people who can help your family follow your plan."
          examples={['A sibling', 'An adult child', 'A close friend', 'A trusted neighbor', 'Your partner']}
          buttonLabel="Add a trusted helper"
          onPress={onAdd}
        />
      ) : (
        <Text style={styles.body}>Family members who can support your plan when needed.</Text>
      )}
      {executors.map((member) => (
        <View key={member.id} style={styles.person}>
          <View style={styles.personCopy}>
            {member.isVerified ? (
              <View style={styles.verifiedAvatar}>
                <MaterialSymbol ios="checkmark.seal" android="verified" size={18} color={stitchColors.primaryContainer} />
              </View>
            ) : (
              <View style={styles.initials}>
                <Text style={styles.initialsLabel}>{initials(member.fullName)}</Text>
              </View>
            )}
            <View style={styles.personText}>
              <View style={styles.nameRow}>
                <Text style={styles.personName} numberOfLines={1}>{member.fullName}</Text>
                <Text style={styles.primaryBadge}>Helper</Text>
              </View>
              <Text style={styles.personDetail} numberOfLines={1}>{label(member.relationship)}</Text>
            </View>
          </View>
          <View style={styles.personActions}>
            <Text style={styles.confirmed}>{member.isVerified ? 'Verified' : 'Unverified'}</Text>
          </View>
        </View>
      ))}
      {executors.length > 0 ? (
        <Pressable accessibilityRole="button" onPress={onAdd} style={styles.dashed}>
          <MaterialSymbol ios="person.crop.circle.badge.plus" android="person_add" size={16} color={stitchColors.onSurfaceVariant} />
          <Text style={styles.dashedLabel}>Add trusted helper</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');
}

function label(value: string): string {
  return value.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (letter) => letter.toUpperCase());
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  kicker: {
    paddingHorizontal: 4,
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.55,
    fontWeight: '600',
    color: stitchColors.onSurfaceVariant,
    textTransform: 'uppercase',
  },
  panelTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  panelTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  emptyBlock: {
    gap: 8,
    padding: 14,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLow,
  },
  emptyTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  emptyBody: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onSurfaceVariant,
  },
  emptyButton: {
    alignSelf: 'flex-start',
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: stitchColors.secondary,
    backgroundColor: 'transparent',
  },
  emptyButtonLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    fontWeight: '700',
    color: stitchColors.secondary,
  },
  tabs: {
    flexDirection: 'row',
    gap: 6,
    padding: 4,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: 'rgba(234, 232, 228, 0.5)',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 8,
  },
  tabSelected: {
    backgroundColor: stitchColors.primaryContainer,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 2,
  },
  tabLabel: {
    marginTop: 2,
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '600',
    color: stitchColors.onSurfaceVariant,
    textAlign: 'center',
  },
  tabLabelSelected: {
    color: stitchColors.onPrimary,
  },
  tabDetail: {
    marginTop: 2,
    fontFamily: stitchFontFamily,
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '700',
    color: stitchColors.onSurfaceVariant,
    opacity: 0.8,
    textAlign: 'center',
  },
  tabDetailSelected: {
    color: stitchColors.onPrimary,
  },
  panel: {
    minHeight: 300,
  },
  playbook: {
    gap: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: 'rgba(198, 198, 205, 0.5)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  guideList: {
    gap: 8,
  },
  panelTitleBlock: {
    gap: 4,
  },
  panelHelper: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onSurfaceVariant,
  },
  emptyExamplesLead: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: stitchColors.onSurfaceVariant,
  },
  emptyExampleLine: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 20,
    color: stitchColors.onSurfaceVariant,
  },
  addGuide: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: stitchColors.secondary,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 44,
    justifyContent: 'center',
  },
  addGuideLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    fontWeight: '700',
    color: stitchColors.secondary,
  },
  emptyGuide: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    color: stitchColors.onSurfaceVariant,
  },
  guideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  guideCopy: {
    flex: 1,
  },
  guideTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  guideMeta: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    color: stitchColors.onSurfaceVariant,
  },
  guideAction: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    fontWeight: '700',
    color: stitchColors.secondary,
  },
  pendingAction: {
    opacity: 0.4,
  },
  playbookHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(198, 198, 205, 0.3)',
  },
  playbookHeading: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  routeIcon: {
    width: 32,
    height: 32,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 218, 210, 0.5)',
  },
  playbookText: {
    flex: 1,
    minWidth: 0,
  },
  roadmapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  roadmap: {
    fontFamily: stitchFontFamily,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.4,
    fontWeight: '700',
    color: stitchColors.secondary,
    textTransform: 'uppercase',
  },
  readyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: EMERALD_50,
  },
  readyDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#10B981',
  },
  readyLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 9,
    lineHeight: 12,
    fontWeight: '600',
    color: EMERALD_700,
  },
  playbookTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  customize: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: stitchColors.surfaceContainerHigh,
  },
  customizeLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  body: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onSurfaceVariant,
  },
  phase: {
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLow,
    borderWidth: 1,
    borderColor: 'rgba(234, 232, 228, 0.5)',
  },
  phaseTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  phaseMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  phaseOne: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: stitchColors.secondary,
    fontFamily: stitchFontFamily,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.4,
    fontWeight: '700',
    color: stitchColors.onSecondary,
    textTransform: 'uppercase',
  },
  phaseTwo: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: stitchColors.primary,
    fontFamily: stitchFontFamily,
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 0.4,
    fontWeight: '700',
    color: stitchColors.onPrimary,
    textTransform: 'uppercase',
  },
  phaseTime: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  phaseTimeHot: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: stitchColors.secondary,
  },
  phaseTimeMuted: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: stitchColors.onSurfaceVariant,
  },
  standby: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: EMERALD_50,
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: EMERALD_700,
  },
  pack: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: stitchColors.surfaceContainerHigh,
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: stitchColors.onSurfaceVariant,
  },
  phaseBody: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  phaseIcon: {
    width: 36,
    height: 36,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: 'rgba(198, 198, 205, 0.3)',
  },
  phaseIconDark: {},
  phaseCopy: {
    flex: 1,
    minWidth: 0,
  },
  phaseTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    lineHeight: 18,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  phaseDetail: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSurfaceVariant,
  },
  phaseFooter: {
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(198, 198, 205, 0.2)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  checkpoint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 1,
  },
  checkpointLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
  flow: {
    gap: 8,
    padding: 12,
    borderRadius: 10,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: 'rgba(198, 198, 205, 0.35)',
  },
  flowTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  flowStep: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  flowIndex: {
    width: 22,
    height: 22,
    borderRadius: 11,
    overflow: 'hidden',
    textAlign: 'center',
    lineHeight: 22,
    backgroundColor: stitchColors.primaryContainer,
    fontFamily: stitchFontFamily,
    fontSize: 11,
    fontWeight: '700',
    color: stitchColors.onPrimary,
  },
  flowText: {
    flex: 1,
    minWidth: 0,
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    color: stitchColors.onSurface,
  },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: 8,
  },
  linkLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: stitchColors.primary,
    textDecorationLine: 'underline',
  },
  dashed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: stitchColors.outlineVariant,
    backgroundColor: 'rgba(245, 243, 239, 0.5)',
  },
  dashedLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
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
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardHeading: {
    flex: 1,
  },
  kickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardKicker: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 0.55,
    fontWeight: '600',
    color: stitchColors.secondary,
    textTransform: 'uppercase',
  },
  cardTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  sealPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: stitchColors.surfaceContainerHigh,
  },
  sealLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: stitchColors.onSurfaceVariant,
  },
  outlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 44,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(161, 62, 40, 0.45)',
  },
  outlinePillLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: stitchColors.secondary,
  },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(245, 243, 239, 0.7)',
    borderWidth: 1,
    borderColor: 'rgba(234, 232, 228, 0.4)',
  },
  personCopy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  avatarWarm: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 218, 210, 0.5)',
  },
  initials: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.surfaceContainerHighest,
  },
  initialsLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 16,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  verifiedAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.primaryFixed,
  },
  personText: {
    flex: 1,
    minWidth: 0,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  personName: {
    flexShrink: 1,
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.24,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  personDetail: {
    fontFamily: stitchFontFamily,
    fontSize: 12,
    lineHeight: 16,
    color: stitchColors.onSurfaceVariant,
  },
  relationHot: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.secondary,
  },
  relationMuted: {
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
  personActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusWarm: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: stitchColors.surfaceContainerHigh,
    fontFamily: stitchFontFamily,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
  shareGreen: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: 'rgba(111, 251, 190, 0.3)',
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: stitchColors.onTertiaryContainer,
  },
  sharePlain: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: stitchColors.surfaceContainerHigh,
    fontFamily: stitchFontFamily,
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  primaryBadge: {
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: stitchColors.primaryFixed,
    fontFamily: stitchFontFamily,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '700',
    color: stitchColors.primary,
  },
  coBadge: {
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: stitchColors.surfaceContainerHigh,
    fontFamily: stitchFontFamily,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.onSurfaceVariant,
  },
  confirmed: {
    overflow: 'hidden',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: stitchColors.surfaceContainerHigh,
    fontFamily: stitchFontFamily,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '500',
    color: stitchColors.onTertiaryContainer,
  },
  iconButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
