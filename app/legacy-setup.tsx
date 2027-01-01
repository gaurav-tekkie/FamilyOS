import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';

import { InstructionSheet, type InstructionDraft } from '@/components/legacy/InstructionSheet';
import { FlowHeader } from '@/components/stitch/FlowHeader';
import { flow } from '@/constants/flow';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { authErrorMessage } from '@/lib/auth/errors';
import { useAuth } from '@/lib/auth/session';
import * as confidentialApi from '@/lib/confidential/api';
import { releaseTriggers } from '@/lib/confidential/api';
import * as familyApi from '@/lib/family/api';
import type { FamilyMemberRecord } from '@/lib/family/types';
import * as legacyApi from '@/lib/legacy/api';
import type { LegacyCatalogItem, LegacySetupItem, RecipientCatalog } from '@/lib/legacy/api';
import { confirmationForLegacyAction, legacyBiometricReady } from '@/lib/legacy/confirm';
import { clearRecipientDrafts, listRecipientDrafts, readRecipientDraft } from '@/lib/legacy/recipient-draft';

const CATEGORIES = ['Bank Accounts', 'Insurance Policies', 'Loans', 'Property and Assets', 'Vehicles', 'Identity', 'Legal', 'Medical', 'Education', 'Keys and valuables', 'Important Documents', 'Secure Instructions', 'Other eligible personal records'];

export default function LegacySetupScreen() {
  const { user } = useAuth();
  const params = useLocalSearchParams<{ step?: string; returnStep?: string }>();
  const [step, setStep] = useState(Number(params.step) || 2);
  const [catalog, setCatalog] = useState<RecipientCatalog | null>(null);
  const [selected, setSelected] = useState<LegacySetupItem[]>([]);
  const [members, setMembers] = useState<FamilyMemberRecord[]>([]);
  const [days, setDays] = useState(10);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [secretOpen, setSecretOpen] = useState(false);
  const [remainingOnly, setRemainingOnly] = useState(false);
  const [excluded, setExcluded] = useState<LegacySetupItem[]>([]);
  const [helperIds, setHelperIds] = useState<string[]>([]);
  const [editing, setEditing] = useState<confidentialApi.ConfidentialInstruction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [secrets, setSecrets] = useState<confidentialApi.ConfidentialInstruction[]>([]);
  const started = useRef(false);
  const selectedRef = useRef<LegacySetupItem[]>([]);
  const returnStepRef = useRef<number | null>(params.returnStep === '7' ? 7 : null);
  const [ready, setReady] = useState(false);
  const [recipientPassword, setRecipientPassword] = useState('');
  const [leavePrompt, setLeavePrompt] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [biometricReady, setBiometricReady] = useState(false);
  const [biometricName, setBiometricName] = useState('biometrics');
  const [draftTick, setDraftTick] = useState(0);

  const load = useCallback(async () => {
    const [nextCatalog, setup, rules, people, notes] = await Promise.all([
      legacyApi.recipientCatalog(),
      legacyApi.readLegacySetup(),
      legacyApi.listRules(),
      familyApi.listMembers(),
      confidentialApi.listConfidential(),
    ]);
    setCatalog(nextCatalog);
    setMembers(people);
    setSecrets(notes.filter((note) => !note.isDeleted));
    setExcluded(setup.exclusions);
    setHelperIds(setup.helperMemberIds ?? []);
    const prepared = nextCatalog.items.filter((item) => item.recipients.length > 0).map(keyOf);
    const saved = setup.selectedItems.map(keyOf);
    const keys = new Set([...saved, ...prepared].map(itemKey));
    const restored = nextCatalog.items.filter((item) => keys.has(itemKey(item))).map(keyOf);
    if (!started.current) {
      selectedRef.current = restored;
      setSelected(restored);
      if (rules[0]?.inactivityDays) setDays(rules[0].inactivityDays);
      if (!params.step && setup.currentStep > 1 && setup.currentStep < 9) setStep(setup.currentStep);
      started.current = true;
      setReady(true);
      setDraftTick((value) => value + 1);
      return;
    }
    setSelected((current) => {
      const kept = current.filter((row) => nextCatalog.items.some((item) => same(row, item)));
      const extra = restored.filter((row) => !kept.some((item) => same(item, row)) && nextCatalog.items.some((item) => same(row, item) && item.recipients.length > 0));
      const next = [...kept, ...extra];
      selectedRef.current = next;
      return next;
    });
    setDraftTick((value) => value + 1);
  }, [params.step]);

  useFocusEffect(useCallback(() => {
    void load().catch((cause) => {
      setReady(true);
      setError(authErrorMessage(cause, 'Could not load Legacy setup'));
    });
    void legacyBiometricReady().then((status) => {
      setBiometricReady(status.ready);
      setBiometricName(status.label);
    });
  }, [load]));

  const items = catalog?.items ?? [];
  const chosen = items.filter((item) => selected.some((row) => same(row, item)));
  const visibleItems = remainingOnly
    ? items.filter((item) => item.recipients.length === 0 && !excluded.some((row) => same(row, item)))
    : items;
  const helpers = useMemo(() => eligibleHelpers(members, user?.id ?? null), [members, user?.id]);
  const selectedHelpers = helpers.filter((member) => helperIds.includes(member.id));

  async function persist(nextStep: number) {
    await legacyApi.saveLegacySetup({ currentStep: nextStep, selectedItems: selectedRef.current });
  }

  function rememberReturn(next: number | null) {
    returnStepRef.current = next;
    router.setParams({ returnStep: next ? String(next) : '' });
  }

  async function go(nextStep: number) {
    setBusy(true);
    setError(null);
    try {
      const pendingReturn = returnStepRef.current;
      const destination = pendingReturn && nextStep !== 8 && nextStep !== 9 ? pendingReturn : nextStep;
      if (step === 6) await saveCheckIn();
      await persist(destination);
      setRemainingOnly(false);
      rememberReturn(null);
      setStep(destination);
    } catch (cause) {
      setError(authErrorMessage(cause, step === 6 ? 'Could not save check-in preferences' : 'Could not save your progress'));
    } finally {
      setBusy(false);
    }
  }

  function editFromReview(nextStep: number) {
    rememberReturn(7);
    setStep(nextStep);
    void persist(7).catch((cause) => setError(authErrorMessage(cause, 'Could not save your progress')));
  }

  async function goBack(previousStep: number) {
    const destination = returnStepRef.current ?? previousStep;
    setBusy(true);
    setError(null);
    try {
      if (step === 6) await saveCheckIn();
      await persist(destination);
      rememberReturn(null);
      setStep(destination);
    } catch (cause) {
      setError(authErrorMessage(cause, step === 6 ? 'Could not save check-in preferences' : 'Could not save your progress'));
    } finally {
      setBusy(false);
    }
  }

  async function openRecipients(item: LegacyCatalogItem) {
    setBusy(true);
    setError(null);
    try {
      await persist(step);
      router.push({ pathname: '/legacy-recipients', params: { subjectType: item.subjectType, subjectId: item.subjectId, draft: '1' } });
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not save your progress'));
    } finally {
      setBusy(false);
    }
  }

  async function saveForLater() {
    const drafts = listRecipientDrafts();
    const typed = (step === 9 ? confirmPassword : recipientPassword).trim();
    if (drafts.length > 0 && typed === '') {
      setLeavePrompt(true);
      setError('Enter your password once to save the recipient choices before leaving.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (drafts.length > 0) {
        const confirmation = await confirmationForLegacyAction('Save recipient choices', typed);
        await legacyApi.saveRecipientBatch({ ...confirmation, items: drafts });
        clearRecipientDrafts();
        setRecipientPassword('');
        setLeavePrompt(false);
      }
      if (step === 6) await saveCheckIn();
      await persist(returnStepRef.current ?? step);
      rememberReturn(null);
      router.replace('/(tabs)/legacy');
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not save your progress'));
    } finally {
      setBusy(false);
    }
  }

  async function saveRecipientsAndContinue() {
    await go(5);
  }

  async function saveCheckIn() {
    const rules = await legacyApi.listRules();
    if (rules[0]) await legacyApi.updateRule(rules[0].id, { inactivityDays: days });
    else await legacyApi.createRule({ inactivityDays: days, requiredApprovals: 2, ownerReleaseEnabled: false, status: 'PAUSED' });
  }

  async function finish() {
    setBusy(true);
    setError(null);
    try {
      const activating = canActivateNow;
      const confirmation = await confirmationForLegacyAction(activating ? 'Activate your Legacy plan' : 'Save your Legacy plan', confirmPassword);
      const drafts = listRecipientDrafts();
      if (drafts.length > 0) {
        await legacyApi.saveRecipientBatch({ ...confirmation, items: drafts });
        clearRecipientDrafts();
        setDraftTick((value) => value + 1);
      }
      await saveCheckIn();
      await legacyApi.confirmLegacySetup(confirmation);
      if (activating) await legacyApi.activateLegacySetup(confirmation);
      setConfirmPassword('');
      rememberReturn(null);
      router.replace('/(tabs)/legacy');
    } catch (cause) {
      setError(authErrorMessage(cause, canActivateNow ? 'Could not activate your Legacy plan' : 'Could not save your Legacy plan'));
    } finally {
      setBusy(false);
    }
  }

  async function keepPrivate(remaining: LegacySetupItem[]) {
    const setup = await legacyApi.readLegacySetup();
    const merged = [...setup.exclusions, ...remaining];
    await legacyApi.saveLegacyExclusions(merged);
    setExcluded(merged);
    await go(9);
  }

  function toggleItem(item: LegacyCatalogItem) {
    setSelected((current) => {
      const next = current.some((row) => same(row, item)) ? current.filter((row) => !same(row, item)) : [...current, keyOf(item)];
      selectedRef.current = next;
      return next;
    });
  }

  async function toggleHelper(member: FamilyMemberRecord) {
    try {
      const next = helperIds.includes(member.id) ? helperIds.filter((id) => id !== member.id) : [...helperIds, member.id];
      const setup = await legacyApi.saveLegacyHelpers(next);
      setHelperIds(setup.helperMemberIds ?? next);
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not update this trusted helper'));
    }
  }

  async function saveInstruction(draft: InstructionDraft) {
    const input = {
      instructionTitle: draft.title,
      instructionCategory: draft.category,
      instructionText: draft.instructionText,
      releaseTrigger: (draft.releaseTrigger ?? 'MANUAL') as confidentialApi.ConfidentialInput['releaseTrigger'],
    };
    if (editing) await confidentialApi.updateConfidential(editing.id, input);
    else await confidentialApi.createConfidential(input);
    setSecretOpen(false);
    setEditing(null);
    await load();
  }

  const setupRemaining = items.filter((item) => pendingMemberIds(item, draftTick).length === 0 && !excluded.some((row) => same(row, item)));
  const canActivateNow = selectedHelpers.length >= 2 && setupRemaining.length === 0 && days > 0;
  const people = catalog?.people ?? [];
  const preparedCount = items.filter((item) => pendingMemberIds(item, draftTick).length > 0).length;

  return (
    <View style={styles.screen}>
      <FlowHeader fallback="/legacy" />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.progress}>Step {Math.min(step, 9)} of 9</Text>
        {!ready ? <Text style={styles.body}>Loading your Legacy plan...</Text> : null}
        {ready && step === 2 ? (
          <>
            <Text style={styles.title}>What Would You Like to Prepare?</Text>
            <Text style={styles.body}>{"Choose the information you'd like someone you trust to access when your Legacy plan is verified."}</Text>
            <Text style={styles.body}>Records you already share stay shared. Choosing them for Legacy does not change who can see them today.</Text>
            {items.length === 0 ? <Text style={styles.body}>Nothing eligible is in your Vault yet. You can continue and add records later.</Text> : null}
            {CATEGORIES.map((category) => {
              const rows = visibleItems.filter((item) => (item.category ?? 'Other eligible personal records') === category);
              if (rows.length === 0) return null;
              return (
                <View key={category} style={styles.card}>
                  <Text style={styles.cardTitle}>{category}</Text>
                  {rows.map((item) => (
                    <Pressable key={`${item.subjectType}:${item.subjectId}`} accessibilityRole="checkbox" accessibilityState={{ checked: selected.some((row) => same(row, item)) }} onPress={() => toggleItem(item)} style={styles.row}>
                      <Text style={styles.check}>{selected.some((row) => same(row, item)) ? 'Selected' : 'Select'}</Text>
                      <View style={styles.rowText}>
                        <Text style={styles.cardTitle}>{item.title}</Text>
                        {item.attachedCount ? <Text style={styles.body}>Includes {item.attachedCount} attached document{item.attachedCount === 1 ? '' : 's'}</Text> : null}
                      </View>
                    </Pressable>
                  ))}
                </View>
              );
            })}
            {(catalog?.unavailableItems ?? []).map((item) => (
              <View key={item.subjectId} style={styles.card}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.body}>{item.reason}</Text>
              </View>
            ))}
            <Actions busy={busy} primary="Continue" onPrimary={() => void go(3)} secondary="Save and Finish Later" onSecondary={() => void saveForLater()} />
          </>
        ) : null}
        {ready && step === 3 ? (
          <>
            <Text style={styles.title}>Anything Else They Should Know?</Text>
            <Text style={styles.body}>Leave helpful information or instructions for the people you care about.</Text>
            <Text style={styles.body}>You can note where papers are kept, who to call, or family responsibilities. Do not put passwords here.</Text>
            {items.filter((item) => item.subjectType === 'CONFIDENTIAL').map((item) => (
              <View key={item.subjectId} style={styles.card}>
                <Pressable accessibilityRole="checkbox" onPress={() => toggleItem(item)}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.body}>{selected.some((row) => same(row, item)) ? 'Included' : 'Tap to include'}</Text>
                </Pressable>
                <Pressable onPress={() => {
                  const note = secrets.find((row) => row.id === item.subjectId);
                  if (!note) return;
                  setEditing(note);
                  setSecretOpen(true);
                }}>
                  <Text style={styles.link}>Edit</Text>
                </Pressable>
              </View>
            ))}
            <Actions busy={busy} primary="Continue" onPrimary={() => void go(4)} secondary="Skip for Now" onSecondary={() => void go(4)} extra="Add Instruction" onExtra={() => { setEditing(null); setSecretOpen(true); }} back={() => void goBack(2)} later={() => void saveForLater()} />
          </>
        ) : null}
        {ready && step === 4 ? (
          <>
            <Text style={styles.title}>Who Should Receive This Information?</Text>
            <Text style={styles.body}>Choose the people who can access each item after your Legacy plan is verified.</Text>
            <Text style={styles.body}>Choose recipients for every item. You confirm with your password once, at the end.</Text>
            <Text style={styles.notice}>{"These people won't receive access now. Access begins only after your Legacy plan is verified."}</Text>
            {chosen.length === 0 ? <Text style={styles.body}>No items are selected yet. You can go back and choose them, or continue and add them later.</Text> : null}
            {chosen.map((item) => (
              <Pressable key={`${item.subjectType}:${item.subjectId}`} style={styles.card} onPress={() => void openRecipients(item)}>
                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.body}>{recipientLabel(item, people, draftTick)}</Text>
              </Pressable>
            ))}
            <Actions busy={busy} primary="Continue" onPrimary={() => void saveRecipientsAndContinue()} back={() => void goBack(3)} later={() => void saveForLater()} />
          </>
        ) : null}
        {ready && step === 5 ? (
          <>
            <Text style={styles.title}>Who Can Help Verify Your Plan?</Text>
            <Text style={styles.body}>Trusted helpers can help confirm when your Legacy plan needs attention. They do not automatically see your private information.</Text>
            {helpers.map((member) => (
              <Pressable key={member.id} style={styles.card} onPress={() => void toggleHelper(member)}>
                <Text style={styles.cardTitle}>{member.fullName}</Text>
                <Text style={styles.body}>{helperIds.includes(member.id) ? 'Trusted helper' : 'Tap to choose'}</Text>
              </Pressable>
            ))}
            {selectedHelpers.length < 2 ? <Text style={styles.notice}>{`Your plan can be saved now. You'll need ${selectedHelpers.length === 0 ? 'two trusted helpers' : 'one more trusted helper'} before verified release can be enabled.`}</Text> : null}
            <Text style={styles.body}>Helpers outside your household are not available yet.</Text>
            <Actions busy={busy} primary="Continue" onPrimary={() => void go(6)} secondary="Skip for Now" onSecondary={() => void go(6)} back={() => void goBack(4)} later={() => void saveForLater()} />
          </>
        ) : null}
        {ready && step === 6 ? (
          <>
            <Text style={styles.title}>How Often Should We Check In?</Text>
            <Text style={styles.body}>{"A simple check-in lets Family OS know you're available. If you miss your chosen period, a verification process can begin."}</Text>
            {[10, 30, 60, 90].map((value) => (
              <Pressable key={value} accessibilityRole="button" style={styles.card} onPress={() => setDays(value)}>
                <Text style={styles.cardTitle}>{value === days ? 'Selected: ' : ''}After {value} days without a check-in</Text>
              </Pressable>
            ))}
            <Text style={styles.body}>{"We'll try to contact you. Your trusted helpers may be asked to verify. Only your selected information may become available after all release checks are satisfied."}</Text>
            <Pressable onPress={() => setDetailsOpen((open) => !open)}><Text style={styles.link}>{detailsOpen ? 'Hide the timing details' : 'Show the timing details'}</Text></Pressable>
            {detailsOpen ? <Text style={styles.body}>After a missed check-in there is a 72-hour grace period. Helpers are asked only after the required contact check. If enough helpers agree, you still have 48 hours to cancel. A dispute stops that attempt.</Text> : null}
            <Actions busy={busy} primary="Continue" onPrimary={() => void go(7)} back={() => void goBack(5)} later={() => void saveForLater()} />
          </>
        ) : null}
        {ready && step === 7 ? (
          <>
            <Text style={styles.title}>Everything in One Place</Text>
            <Text style={styles.body}>Take a moment to review your choices before saving.</Text>
            <ReviewLine title="Information Prepared" detail={preparedSummary(chosen)} onPress={() => editFromReview(2)} />
            <ReviewLine title="People Selected" detail={chosenPeople(chosen, people, draftTick)} onPress={() => editFromReview(4)} />
            <ReviewLine title="Trusted Helpers" detail={`${selectedHelpers.length} helper${selectedHelpers.length === 1 ? '' : 's'} selected`} onPress={() => editFromReview(5)} />
            <ReviewLine title="Check-In Preference" detail={`${days} days`} onPress={() => editFromReview(6)} />
            <ReviewLine title="Plan Status" detail={selectedHelpers.length >= 2 ? 'Ready for verification' : 'Prepared Only'} onPress={() => editFromReview(5)} />
            <Actions busy={busy} primary="Continue" onPrimary={() => void go(8)} back={() => void goBack(6)} later={() => void saveForLater()} />
          </>
        ) : null}
        {ready && step === 8 ? (
          <>
            <Text style={styles.title}>One Last Check</Text>
            <Text style={styles.body}>{`You've prepared ${preparedCount} of your ${items.length} eligible items.`}</Text>
            {setupRemaining.length === 0 ? (
              <Text style={styles.body}>Every eligible item is either prepared or kept private.</Text>
            ) : (
              <>
                <Text style={styles.body}>{`${setupRemaining.length} items haven't been included in your Legacy plan.`}</Text>
                <Text style={styles.body}>If you do not want these items in your Legacy plan, tap Keep These Private. Until every remaining item is prepared or kept private, this check will keep coming back.</Text>
              </>
            )}
            {CATEGORIES.map((category) => {
              const rows = setupRemaining.filter((item) => (item.category ?? 'Other eligible personal records') === category);
              if (rows.length === 0) return null;
              return (
                <View key={category} style={styles.card}>
                  <Text style={styles.cardTitle}>{category}</Text>
                  {rows.map((item) => (
                    <Text key={`${item.subjectType}:${item.subjectId}`} style={styles.body}>{item.title}</Text>
                  ))}
                </View>
              );
            })}
            {setupRemaining.length === 0 ? (
              <Actions busy={busy} primary="Continue" onPrimary={() => void go(9)} back={() => void goBack(7)} later={() => void saveForLater()} />
            ) : (
              <Actions busy={busy} primary="Review Remaining Items" onPrimary={() => { setRemainingOnly(true); setStep(2); }} extra="Keep These Private" onExtra={() => void keepPrivate(setupRemaining.map(keyOf)).catch((cause) => setError(authErrorMessage(cause, 'Could not save that choice')))} secondary="Finish for Now" onSecondary={() => void go(9)} later={() => void saveForLater()} />
            )}
          </>
        ) : null}
        {ready && step === 9 ? (
          <>
            <Text style={styles.title}>Your Legacy Plan Is Ready to Save</Text>
            <Text style={styles.body}>{preparedCount} items prepared. {chosenPeople(chosen, people, draftTick)}. {selectedHelpers.length} trusted helpers. Check-in after {days} days.</Text>
            {selectedHelpers.length < 2 ? <Text style={styles.notice}>Prepared Only. Verified release needs two trusted helpers.</Text> : null}
            <Text style={styles.body}>{canActivateNow ? 'Your password is needed once. This saves the plan and turns on plan checks. Nothing is shared now.' : 'Your password is needed once to save this plan. Plan checks stay off until two trusted helpers are chosen and every item is prepared or kept private.'}</Text>
            <Text style={styles.body}>{biometricReady ? `Confirm with ${biometricName}, or enter your password.` : 'Enter your password.'}</Text>
            <TextInput
              accessibilityLabel="Password to save this Legacy plan"
              secureTextEntry
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Password"
              placeholderTextColor={flow.muted}
              style={styles.input}
            />
            <Actions busy={busy} primary={biometricReady && confirmPassword.trim() === '' ? `${canActivateNow ? 'Activate' : 'Save'} with ${biometricName}` : canActivateNow ? 'Activate My Legacy Plan' : 'Save My Legacy Plan'} onPrimary={() => void finish()} secondary="Review My Choices" onSecondary={() => setStep(7)} later={() => void saveForLater()} />
          </>
        ) : null}
        {leavePrompt && listRecipientDrafts().length > 0 && step !== 9 ? (
          <>
            <Text style={styles.body}>Enter your password once to save the recipient choices before leaving.</Text>
            <TextInput
              accessibilityLabel="Password to save recipient choices"
              secureTextEntry
              value={recipientPassword}
              onChangeText={setRecipientPassword}
              placeholder="Password"
              placeholderTextColor={flow.muted}
              style={styles.input}
            />
          </>
        ) : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
      </ScrollView>
      {secretOpen ? <InstructionSheet visible heading={editing ? 'Edit instruction' : 'Add a secure instruction'} saveLabel="Save instruction" initial={editing ? { title: editing.instructionTitle, instructionText: editing.instructionText ?? '', category: editing.instructionCategory as InstructionDraft['category'], releaseTrigger: editing.releaseTrigger } : null} triggers={releaseTriggers} onClose={() => { setSecretOpen(false); setEditing(null); }} onSave={(draft) => void saveInstruction(draft).catch((cause) => setError(authErrorMessage(cause, 'Could not save the instruction')))} /> : null}
    </View>
  );
}

function keyOf(item: { subjectType: LegacySetupItem['subjectType']; subjectId: string }): LegacySetupItem {
  return { subjectType: item.subjectType, subjectId: item.subjectId };
}

function itemKey(item: { subjectType: string; subjectId: string }) {
  return `${item.subjectType}:${item.subjectId}`;
}

function same(left: LegacySetupItem, right: { subjectType: string; subjectId: string }) {
  return left.subjectType === right.subjectType && left.subjectId === right.subjectId;
}

function eligibleHelpers(members: FamilyMemberRecord[], actorId: string | null) {
  const seen = new Set<string>();
  return members.filter((member) => {
    if (!member.userId || member.userId === actorId || member.isDeleted) return false;
    if (member.relationship === 'CHILD') return false;
    if (seen.has(member.userId)) return false;
    seen.add(member.userId);
    return true;
  });
}

function ReviewLine({ title, detail, onPress }: { title: string; detail: string; onPress: () => void }) {
  return (
    <Pressable style={styles.card} onPress={onPress}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.body}>{detail}</Text>
      <Text style={styles.link}>Edit</Text>
    </Pressable>
  );
}

function recipientLabel(item: LegacyCatalogItem, people: { memberId: string; name: string }[], _draftTick = 0) {
  const draft = readRecipientDraft(item.subjectType, item.subjectId);
  const memberIds = draft ?? item.recipients.map((recipient) => recipient.memberId);
  if (memberIds.length === 0) return 'Recipients: Not selected';
  const names = memberIds.map((memberId) => people.find((person) => person.memberId === memberId)?.name ?? 'Selected person');
  return draft ? `Recipients: ${names.join(', ')} (not saved yet)` : `Recipients: ${names.join(', ')}`;
}

function preparedSummary(items: LegacyCatalogItem[]) {
  const counts = new Map<string, number>();
  for (const item of items) {
    const category = item.category ?? 'Other eligible personal records';
    counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  if (counts.size === 0) return 'Nothing selected yet';
  return [...counts.entries()].map(([category, count]) => `${count} ${category}`).join(', ');
}

function pendingMemberIds(item: LegacyCatalogItem, _draftTick = 0) {
  const draft = readRecipientDraft(item.subjectType, item.subjectId);
  return draft ?? item.recipients.map((recipient) => recipient.memberId);
}

function chosenPeople(items: LegacyCatalogItem[], people: { memberId: string; name: string }[], draftTick = 0) {
  const names = [...new Set(items.flatMap((item) => pendingMemberIds(item, draftTick).map((memberId) => people.find((person) => person.memberId === memberId)?.name ?? 'Selected person')))];
  return names.length === 0 ? 'No one selected yet' : names.join(', ');
}

function Actions({ busy, primary, onPrimary, secondary, onSecondary, extra, onExtra, back, later }: { busy: boolean; primary: string; onPrimary: () => void; secondary?: string; onSecondary?: () => void; extra?: string; onExtra?: () => void; back?: () => void; later?: () => void }) {
  return (
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" disabled={busy} style={styles.primary} onPress={onPrimary}><Text style={styles.primaryLabel}>{primary}</Text></Pressable>
      {extra && onExtra ? <Pressable accessibilityRole="button" style={styles.secondary} onPress={onExtra}><Text style={styles.link}>{extra}</Text></Pressable> : null}
      {secondary && onSecondary ? <Pressable accessibilityRole="button" style={styles.secondary} onPress={onSecondary}><Text style={styles.link}>{secondary}</Text></Pressable> : null}
      {back ? <Pressable accessibilityRole="button" style={styles.secondary} onPress={back}><Text style={styles.link}>Back</Text></Pressable> : null}
      {later ? <Pressable accessibilityRole="button" style={styles.secondary} onPress={later}><Text style={styles.link}>Save and Finish Later</Text></Pressable> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: flow.cream },
  content: { padding: 20, paddingBottom: 48, gap: 12 },
  progress: { color: flow.teal, fontFamily: stitchFontFamily, fontWeight: '700' },
  title: { color: flow.ink, fontFamily: stitchFontFamily, fontSize: 30, lineHeight: 36, fontWeight: '700' },
  card: { backgroundColor: flow.card, borderRadius: 16, padding: 16, gap: 6, borderWidth: 1, borderColor: flow.border },
  cardTitle: { color: flow.ink, fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700' },
  body: { color: flow.muted, fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 22 },
  notice: { color: flow.ink, fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 20 },
  link: { color: flow.teal, fontFamily: stitchFontFamily, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 8 },
  rowText: { flex: 1 },
  check: { color: flow.teal, fontFamily: stitchFontFamily, width: 72, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: flow.border, borderRadius: 14, padding: 12, color: flow.ink, backgroundColor: flow.card },
  actions: { gap: 8, marginTop: 8 },
  primary: { backgroundColor: flow.teal, borderRadius: 14, minHeight: 48, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  primaryLabel: { color: '#FFFFFF', fontFamily: stitchFontFamily, fontWeight: '700', fontSize: 16 },
  secondary: { alignItems: 'center', paddingVertical: 8 },
  error: { color: stitchColors.error, fontFamily: stitchFontFamily },
});
