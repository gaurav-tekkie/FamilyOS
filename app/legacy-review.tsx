import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { InstructionSheet, type InstructionDraft } from '@/components/legacy/InstructionSheet';
import { FlowHeader, goBackOr } from '@/components/stitch/FlowHeader';
import { flow } from '@/constants/flow';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { authErrorMessage } from '@/lib/auth/errors';
import * as confidentialApi from '@/lib/confidential/api';
import type { ConfidentialInstruction } from '@/lib/confidential/api';
import { releaseTriggers } from '@/lib/confidential/api';
import * as dashboardApi from '@/lib/dashboard/api';
import type { LegacyBeneficiary } from '@/lib/dashboard/types';
import * as instructionApi from '@/lib/instructions/api';
import type { FamilyInstruction } from '@/lib/instructions/api';
import * as legacyApi from '@/lib/legacy/api';
import { confirmationForLegacyAction, legacyBiometricReady } from '@/lib/legacy/confirm';
import type { LegacyReleaseRule, RecipientCatalog } from '@/lib/legacy/api';

export default function LegacyReviewScreen() {
  const [catalog, setCatalog] = useState<RecipientCatalog | null>(null);
  const [guides, setGuides] = useState<FamilyInstruction[]>([]);
  const [secrets, setSecrets] = useState<ConfidentialInstruction[]>([]);
  const [archivedSecrets, setArchivedSecrets] = useState<ConfidentialInstruction[]>([]);
  const [archivedGuides, setArchivedGuides] = useState<FamilyInstruction[]>([]);
  const [people, setPeople] = useState<LegacyBeneficiary[]>([]);
  const [rule, setRule] = useState<LegacyReleaseRule | null>(null);
  const [guideDraft, setGuideDraft] = useState<FamilyInstruction | null>(null);
  const [secretDraft, setSecretDraft] = useState<ConfidentialInstruction | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [secretOpen, setSecretOpen] = useState(false);
  const [shareId, setShareId] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [activatePassword, setActivatePassword] = useState('');
  const [activateOpen, setActivateOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<{ kind: 'secret' | 'guide'; id: string; title: string } | null>(null);
  const [biometricReady, setBiometricReady] = useState(false);
  const [biometricName, setBiometricName] = useState('biometrics');

  const load = useCallback(async () => {
    const [nextCatalog, nextGuides, nextSecrets, roles, rules] = await Promise.all([
      legacyApi.recipientCatalog(),
      instructionApi.listInstructions(true),
      confidentialApi.listConfidential(true),
      dashboardApi.legacyRoles(),
      legacyApi.listRules(),
    ]);
    setCatalog(nextCatalog);
    setGuides(nextGuides.filter((guide) => !guide.isDeleted));
    setArchivedGuides(nextGuides.filter((guide) => guide.isDeleted));
    setSecrets(nextSecrets.filter((secret) => !secret.isDeleted));
    setArchivedSecrets(nextSecrets.filter((secret) => secret.isDeleted));
    setPeople(roles.beneficiaries);
    setRule(rules[0] ?? null);
  }, []);

  useFocusEffect(useCallback(() => {
    void load().catch((cause) => setError(authErrorMessage(cause, 'Could not load your plan')));
    void legacyBiometricReady().then((status) => {
      setBiometricReady(status.ready);
      setBiometricName(status.label);
    });
  }, [load]));

  async function saveGuide(draft: InstructionDraft) {
    if (guideDraft) await instructionApi.updateInstruction(guideDraft.id, { title: draft.title, instructionText: draft.instructionText, category: draft.category });
    else await instructionApi.createInstruction({ title: draft.title, instructionText: draft.instructionText, category: draft.category });
    setGuideOpen(false);
    setGuideDraft(null);
    await load();
  }

  async function saveSecret(draft: InstructionDraft) {
    const input = {
      instructionTitle: draft.title,
      instructionCategory: draft.category,
      instructionText: draft.instructionText,
      releaseTrigger: (draft.releaseTrigger ?? 'MANUAL') as confidentialApi.ConfidentialInput['releaseTrigger'],
    };
    if (secretDraft) await confidentialApi.updateConfidential(secretDraft.id, input);
    else await confidentialApi.createConfidential(input);
    setSecretOpen(false);
    setSecretDraft(null);
    await load();
  }

  function recipientsFor(secretId: string) {
    return catalog?.items.find((item) => item.subjectType === 'CONFIDENTIAL' && item.subjectId === secretId)?.recipients ?? [];
  }

  async function shareSecret() {
    if (!shareId || password.trim() === '') {
      setError('Enter your password to share this instruction.');
      return;
    }
    if (recipientsFor(shareId).length === 0) {
      setError('Choose who should receive this instruction before sharing it.');
      return;
    }
    try {
      setError(null);
      await confidentialApi.releaseConfidential(shareId, password);
      setPassword('');
      setShareId(null);
      setShareNotice('Shared with the people you named. Nobody else can open it.');
      await load();
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not share this instruction'));
    }
  }

  async function setPlanStatus(status: 'ACTIVE' | 'PAUSED') {
    if (!rule) return;
    if (status === 'ACTIVE') {
      setActivateOpen(true);
      return;
    }
    try {
      await legacyApi.updateRule(rule.id, { status });
      await load();
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not update the plan'));
    }
  }

  async function activatePlan() {
    try {
      const confirmation = await confirmationForLegacyAction('Activate plan checks', activatePassword);
      await legacyApi.activateLegacySetup(confirmation);
      setActivatePassword('');
      setActivateOpen(false);
      await load();
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not activate this plan'));
    }
  }

  const names = catalog?.people ?? [];

  async function archiveSelected() {
    if (!archiveTarget) return;
    try {
      if (archiveTarget.kind === 'secret') await confidentialApi.deleteConfidential(archiveTarget.id);
      else await instructionApi.deleteInstruction(archiveTarget.id);
      setArchiveTarget(null);
      await load();
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not archive this item'));
    }
  }

  return (
    <View style={styles.screen}>
      <FlowHeader fallback="/legacy" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={styles.title}>Review My Plan</Text>
        <Text style={styles.body}>These choices stay private until a verified release. Choosing them does not share them now.</Text>
        {(catalog?.items ?? []).filter((item) => item.recipients.length > 0).map((item) => (
          <Pressable key={`${item.subjectType}:${item.subjectId}`} style={styles.card} onPress={() => router.push({ pathname: '/legacy-recipients', params: { subjectType: item.subjectType, subjectId: item.subjectId } })}>
            <Text style={styles.cardTitle}>{item.title}</Text>
            <Text style={styles.body}>{item.recipients.map((recipient) => names.find((person) => person.memberId === recipient.memberId)?.name ?? 'Selected person').join(', ')}</Text>
          </Pressable>
        ))}
        <Text style={styles.section}>Secure instructions</Text>
        {secrets.map((secret) => {
          const named = recipientsFor(secret.id);
          return (
            <View key={secret.id} style={styles.card}>
              <Text style={styles.cardTitle}>{secret.instructionTitle}</Text>
              <Text style={styles.body}>{secret.isReleased ? 'Shared with the people you named.' : named.length === 0 ? 'No recipient chosen yet. It stays private.' : `Recipients: ${named.map((recipient) => names.find((person) => person.memberId === recipient.memberId)?.name ?? 'Selected person').join(', ')}`}</Text>
              {archiveTarget?.kind === 'secret' && archiveTarget.id === secret.id ? (
                <ArchiveConfirm title={secret.instructionTitle} onConfirm={() => void archiveSelected()} onCancel={() => setArchiveTarget(null)} />
              ) : shareId === secret.id ? (
                <ShareConfirm
                  password={password}
                  error={error}
                  onChangePassword={setPassword}
                  onConfirm={() => void shareSecret()}
                  onCancel={() => { setShareId(null); setPassword(''); setError(null); }}
                />
              ) : (
                <View style={styles.actions}>
                  <Action label="Edit" onPress={() => { setSecretDraft(secret); setSecretOpen(true); }} />
                  <Action label="Archive" onPress={() => setArchiveTarget({ kind: 'secret', id: secret.id, title: secret.instructionTitle })} />
                  {secret.isReleased ? null : named.length === 0 ? (
                    <Action label="Choose recipients" onPress={() => router.push({ pathname: '/legacy-recipients', params: { subjectType: 'CONFIDENTIAL', subjectId: secret.id } })} />
                  ) : (
                    <Action label="Share with chosen people" onPress={() => { setShareId(secret.id); setPassword(''); setError(null); setShareNotice(null); }} />
                  )}
                </View>
              )}
            </View>
          );
        })}
        <Pressable style={styles.card} onPress={() => { setSecretDraft(null); setSecretOpen(true); }}>
          <Text style={styles.link}>Add a secure instruction</Text>
        </Pressable>
        {shareNotice ? <Text style={styles.body}>{shareNotice}</Text> : null}
        {archivedSecrets.length > 0 ? <Text style={styles.section}>Archived secure instructions</Text> : null}
        {archivedSecrets.map((secret) => (
          <View key={secret.id} style={styles.card}>
            <Text style={styles.cardTitle}>{secret.instructionTitle}</Text>
            <Text style={styles.body}>Archived. It stays private until you unarchive it. Archived items are deleted after 15 days.</Text>
            <View style={styles.actions}>
              <Action label="Unarchive" onPress={() => void confidentialApi.restoreConfidential(secret.id).then(load).catch((cause) => setError(authErrorMessage(cause, 'Could not unarchive this instruction')))} />
            </View>
          </View>
        ))}
        <Text style={styles.section}>Family guidance</Text>
        <Text style={styles.body}>Family guidance stays visible to your household. It is separate from private Legacy items.</Text>
        {guides.map((guide) => (
          <View key={guide.id} style={styles.card}>
            <Text style={styles.cardTitle}>{guide.title}</Text>
            {archiveTarget?.kind === 'guide' && archiveTarget.id === guide.id ? (
              <ArchiveConfirm title={guide.title} onConfirm={() => void archiveSelected()} onCancel={() => setArchiveTarget(null)} />
            ) : (
              <View style={styles.actions}>
                <Action label="Edit" onPress={() => { setGuideDraft(guide); setGuideOpen(true); }} />
                <Action label="Archive" onPress={() => setArchiveTarget({ kind: 'guide', id: guide.id, title: guide.title })} />
              </View>
            )}
          </View>
        ))}
        <Pressable style={styles.card} onPress={() => { setGuideDraft(null); setGuideOpen(true); }}>
          <Text style={styles.link}>Add family guidance</Text>
        </Pressable>
        {archivedGuides.length > 0 ? <Text style={styles.section}>Archived family guidance</Text> : null}
        {archivedGuides.map((guide) => (
          <View key={guide.id} style={styles.card}>
            <Text style={styles.cardTitle}>{guide.title}</Text>
            <Text style={styles.body}>Archived. Unarchive it to show it to your household again. Archived items are deleted after 15 days.</Text>
            <View style={styles.actions}>
              <Action label="Unarchive" onPress={() => void instructionApi.restoreInstruction(guide.id).then(load).catch((cause) => setError(authErrorMessage(cause, 'Could not unarchive this guidance')))} />
            </View>
          </View>
        ))}
        <Text style={styles.section}>People named on your records</Text>
        {people.length === 0 ? <Text style={styles.body}>No nominees are saved yet. You can add them on each account in Vault.</Text> : null}
        {people.map((person) => (
          <View key={person.id} style={styles.card}>
            <Text style={styles.cardTitle}>{person.name}</Text>
            <Text style={styles.body}>{person.assetName}{person.percentageShare == null ? '' : ` · ${person.percentageShare}%`}</Text>
          </View>
        ))}
        <Pressable style={styles.card} onPress={() => router.push('/(tabs)/vault')}>
          <Text style={styles.link}>Manage nominees in Vault</Text>
        </Pressable>
        <Pressable style={styles.card} onPress={() => router.push('/legacy-setup?step=5')}>
          <Text style={styles.link}>Manage trusted helpers</Text>
        </Pressable>
        <Pressable style={styles.card} onPress={() => router.push('/legacy-setup?step=6')}>
          <Text style={styles.link}>Change check-in preference</Text>
        </Pressable>
        {rule ? (
          <Pressable style={styles.card} onPress={() => void setPlanStatus(rule.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE')}>
            <Text style={styles.link}>{rule.status === 'ACTIVE' ? 'Pause plan checks' : 'Activate plan checks'}</Text>
          </Pressable>
        ) : null}
        {activateOpen ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Activate plan checks</Text>
            <Text style={styles.body}>Your plan stays private. Activation starts check-in monitoring and does not share anything now.</Text>
            <Text style={styles.body}>{biometricReady ? `Confirm with ${biometricName}, or enter your password.` : 'Enter your password to activate plan checks.'}</Text>
            <TextInput
              accessibilityLabel="Password to activate plan checks"
              secureTextEntry
              value={activatePassword}
              onChangeText={setActivatePassword}
              placeholder="Password"
              style={styles.input}
            />
            <Pressable style={styles.card} onPress={() => void activatePlan()}>
              <Text style={styles.link}>{biometricReady && activatePassword.trim() === '' ? `Activate with ${biometricName}` : 'Confirm activation'}</Text>
            </Pressable>
          </View>
        ) : null}
        <Pressable style={styles.card} onPress={() => goBackOr('/legacy')}>
          <Text style={styles.link}>Back to your plan</Text>
        </Pressable>
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
      {guideOpen ? <InstructionSheet visible initial={guideDraft ? { title: guideDraft.title, instructionText: guideDraft.instructionText, category: guideDraft.category } : null} onClose={() => { setGuideOpen(false); setGuideDraft(null); }} onSave={(draft) => void saveGuide(draft).catch((cause) => setError(authErrorMessage(cause, 'Could not save guidance')))} /> : null}
      {secretOpen ? <InstructionSheet visible heading={secretDraft ? 'Edit instruction' : 'Add a secure instruction'} saveLabel="Save instruction" triggers={releaseTriggers} initial={secretDraft ? { title: secretDraft.instructionTitle, instructionText: secretDraft.instructionText ?? '', category: secretDraft.instructionCategory as InstructionDraft['category'], releaseTrigger: secretDraft.releaseTrigger } : null} onClose={() => { setSecretOpen(false); setSecretDraft(null); }} onSave={(draft) => void saveSecret(draft).catch((cause) => setError(authErrorMessage(cause, 'Could not save the instruction')))} /> : null}
    </View>
  );
}

function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.action}>
      <Text style={styles.link}>{label}</Text>
    </Pressable>
  );
}

function ArchiveConfirm({ title, onConfirm, onCancel }: { title: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <View style={styles.actions}>
      <Text style={styles.body}>{`Archive ${title}? You can unarchive it later.`}</Text>
      <Action label="Confirm archive" onPress={onConfirm} />
      <Action label="Cancel" onPress={onCancel} />
    </View>
  );
}

function ShareConfirm({
  password,
  error,
  onChangePassword,
  onConfirm,
  onCancel,
}: {
  password: string;
  error: string | null;
  onChangePassword: (value: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <View style={styles.actions}>
      <Text style={styles.body}>Sharing needs your password. Only the people you named can receive this instruction.</Text>
      <TextInput
        accessibilityLabel="Password to share this instruction"
        secureTextEntry
        value={password}
        onChangeText={onChangePassword}
        placeholder="Password"
        placeholderTextColor={stitchColors.onSurfaceVariant}
        style={styles.input}
      />
      <Action label="Confirm share" onPress={onConfirm} />
      <Action label="Cancel" onPress={onCancel} />
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: flow.cream },
  content: { padding: 20, gap: 12, paddingBottom: 40 },
  title: { color: flow.ink, fontFamily: stitchFontFamily, fontSize: 30, lineHeight: 36, fontWeight: '700' },
  section: { color: flow.ink, fontFamily: stitchFontFamily, fontSize: 20, fontWeight: '700', marginTop: 8 },
  card: { backgroundColor: flow.card, borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: flow.border },
  actions: { gap: 4, marginTop: 4 },
  action: { minHeight: 44, justifyContent: 'center', paddingVertical: 8 },
  cardTitle: { color: flow.ink, fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700' },
  body: { color: flow.muted, fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 22 },
  link: { color: flow.teal, fontFamily: stitchFontFamily, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: flow.border, borderRadius: 14, padding: 12, color: flow.ink, backgroundColor: flow.card },
  error: { color: stitchColors.error, fontFamily: stitchFontFamily },
});
