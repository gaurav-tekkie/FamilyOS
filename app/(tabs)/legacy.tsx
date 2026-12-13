import { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFonts } from 'expo-font';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FamilyExperienceSheet } from '@/components/legacy/FamilyExperienceSheet';
import { NomineeSheet } from '@/components/vault/NomineeSheet';
import { InstructionSheet, type InstructionDraft } from '@/components/legacy/InstructionSheet';
import { instructionCategories, type InstructionCategory } from '@/lib/instructions/api';
import { LegacyModules } from '@/components/legacy/LegacyModules';
import { LegacyPlanBanner } from '@/components/legacy/LegacyPlanBanner';
import { LegacyPurpose } from '@/components/legacy/LegacyPurpose';
import { LegacyNextStepCard } from '@/components/legacy/LegacyNextStepCard';
import { LegacyReadinessModal } from '@/components/legacy/LegacyReadinessModal';
import { LegacyStatusCard } from '@/components/legacy/LegacyStatusCard';
import { ReleaseConditions } from '@/components/legacy/ReleaseConditions';
import { RuleSheet } from '@/components/legacy/RuleSheet';
import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { StitchHeader } from '@/components/stitch/StitchHeader';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import * as assetApi from '@/lib/assets/api';
import type { AssetNominee } from '@/lib/assets/api';
import type { FinancialAsset } from '@/lib/assets/types';
import * as dashboardApi from '@/lib/dashboard/api';
import * as familyApi from '@/lib/family/api';
import { useTabScroll } from '@/lib/navigation/tab-scroll';
import type { LegacyBeneficiary, LegacyExecutor, LegacyStatus } from '@/lib/dashboard/types';
import type { FamilyMemberRecord } from '@/lib/family/types';
import { relationshipText } from '@/lib/family/member-form';
import { authErrorMessage } from '@/lib/auth/errors';
import * as confidentialApi from '@/lib/confidential/api';
import { releaseTriggers } from '@/lib/confidential/api';
import type { ConfidentialInstruction } from '@/lib/confidential/api';
import * as instructionApi from '@/lib/instructions/api';
import type { FamilyInstruction } from '@/lib/instructions/api';
import * as legacyApi from '@/lib/legacy/api';
import type { LegacyReleaseRule, LegacyRuleInput } from '@/lib/legacy/api';
import { pickLegacyNextStep, type LegacyNextStepAction } from '@/lib/legacy/ux';

export default function LegacyScreen() {
  useFonts({
    PlusJakartaSans: require('@/assets/fonts/PlusJakartaSans.ttf'),
  });
  const insets = useSafeAreaInsets();
  const { ref: scrollRef, onScroll } = useTabScroll('legacy');
  const [helperOpen, setHelperOpen] = useState(false);
  const [helperMembers, setHelperMembers] = useState<FamilyMemberRecord[]>([]);
  const [helperError, setHelperError] = useState<string | null>(null);
  const [savingHelper, setSavingHelper] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [readinessOpen, setReadinessOpen] = useState(false);
  const [instructions, setInstructions] = useState<FamilyInstruction[]>([]);
  const [secrets, setSecrets] = useState<ConfidentialInstruction[]>([]);
  const [secretOpen, setSecretOpen] = useState(false);
  const [editingSecret, setEditingSecret] = useState<ConfidentialInstruction | null>(null);
  const [rule, setRule] = useState<LegacyReleaseRule | null>(null);
  const [status, setStatus] = useState<LegacyStatus | null>(null);
  const [lastCheckInAt, setLastCheckInAt] = useState<string | null>(null);
  const [beneficiaries, setBeneficiaries] = useState<LegacyBeneficiary[]>([]);
  const [executors, setExecutors] = useState<LegacyExecutor[]>([]);
  const [guideOpen, setGuideOpen] = useState(false);
  const [editingGuide, setEditingGuide] = useState<FamilyInstruction | null>(null);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [savingGuide, setSavingGuide] = useState(false);
  const [savingSecret, setSavingSecret] = useState(false);
  const [savingRule, setSavingRule] = useState(false);
  const [savingNominee, setSavingNominee] = useState(false);
  const [heirAssets, setHeirAssets] = useState<FinancialAsset[]>([]);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [nomineeAsset, setNomineeAsset] = useState<FinancialAsset | null>(null);
  const [nominees, setNominees] = useState<AssetNominee[]>([]);
  const [nomineeError, setNomineeError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [ready, setReady] = useState(false);
  const readyRef = useRef(false);
  const loadId = useRef(0);
  const pendingRef = useRef(new Set<string>());
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async (mode: 'initial' | 'refresh' | 'silent' = 'initial') => {
    const currentLoadId = ++loadId.current;
    if (mode === 'refresh') setRefreshing(true);
    try {
      const [guides, rules, sealed, legacyStatus, roles, family] = await Promise.all([
        instructionApi.listInstructions(),
        legacyApi.listRules(),
        confidentialApi.listConfidential(),
        dashboardApi.legacyStatus(),
        dashboardApi.legacyRoles(),
        familyApi.currentFamily(),
      ]);
      if (currentLoadId !== loadId.current) return false;
      setInstructions(guides.filter((guide) => !guide.isDeleted));
      setSecrets(sealed.filter((secret) => !secret.isDeleted));
      setRule(rules[0] ?? null);
      setStatus(legacyStatus);
      setLastCheckInAt(family.lastCheckInAt);
      setBeneficiaries(roles.beneficiaries);
      setExecutors(roles.executors);
      readyRef.current = true;
      setReady(true);
      if (mode !== 'silent') setNotice(null);
      return true;
    } catch (cause) {
      if (currentLoadId !== loadId.current) return false;
      if (instructionApi.isMissingFamily(cause) || legacyApi.isMissingFamily(cause) || confidentialApi.isMissingFamily(cause)) {
        setInstructions([]);
        setSecrets([]);
        setRule(null);
        setStatus(null);
        setLastCheckInAt(null);
        setBeneficiaries([]);
        setExecutors([]);
        readyRef.current = true;
        setReady(true);
        setNotice('Set up your family before adding instructions or sharing preferences.');
      } else {
        setNotice(authErrorMessage(cause, 'Could not load legacy records'));
      }
      return false;
    } finally {
      if (currentLoadId === loadId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  function beginPending(id: string): boolean {
    if (pendingRef.current.has(id)) return false;
    pendingRef.current.add(id);
    setPendingIds(new Set(pendingRef.current));
    return true;
  }

  function endPending(id: string) {
    pendingRef.current.delete(id);
    setPendingIds(new Set(pendingRef.current));
  }

  useFocusEffect(useCallback(() => {
    void load(readyRef.current ? 'silent' : 'initial');
  }, [load]));

  const nextStep = useMemo(
    () =>
      pickLegacyNextStep({
        status,
        guideCount: instructions.length,
        secretCount: secrets.length,
        hasRule: rule != null,
      }),
    [status, instructions.length, secrets.length, rule],
  );

  const guideDraft = useMemo(() => (editingGuide ? {
    title: editingGuide.title,
    instructionText: editingGuide.instructionText,
    category: editingGuide.category,
  } : null), [editingGuide]);

  async function saveGuide(draft: InstructionDraft) {
    setSavingGuide(true);
    setError(null);
    try {
      if (editingGuide) {
        await instructionApi.updateInstruction(editingGuide.id, draft);
      } else {
        await instructionApi.createInstruction({
          ...draft,
          priorityOrder: instructions.reduce((max, item) => Math.max(max, item.priorityOrder ?? 0), 0) + 1,
        });
      }
      setGuideOpen(false);
      setEditingGuide(null);
      await load('silent');
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not save the guide'));
    } finally {
      setSavingGuide(false);
    }
  }

  const secretDraft = useMemo(() => (editingSecret ? secretToDraft(editingSecret) : null), [editingSecret]);

  async function saveSecret(draft: InstructionDraft) {
    setSavingSecret(true);
    setError(null);
    const body = {
      instructionTitle: draft.title,
      instructionCategory: draft.category,
      instructionText: draft.instructionText,
      releaseTrigger: (draft.releaseTrigger ?? 'MANUAL') as confidentialApi.ConfidentialInput['releaseTrigger'],
    };
    try {
      if (editingSecret) await confidentialApi.updateConfidential(editingSecret.id, body);
      else await confidentialApi.createConfidential(body);
      setSecretOpen(false);
      setEditingSecret(null);
      await load('silent');
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not save secure information'));
    } finally {
      setSavingSecret(false);
    }
  }

  async function releaseSecret(secret: ConfidentialInstruction) {
    if (!beginPending(secret.id)) return;
    try {
      const updated = await confidentialApi.releaseConfidential(secret.id);
      await load('silent');
      setNotice(`${updated.instructionTitle} is now shared`);
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not share this information'));
    } finally {
      endPending(secret.id);
    }
  }

  function confirmArchive(id: string, title: string, message: string, action: () => Promise<void>) {
    if (!beginPending(id)) return;
    let confirmed = false;
    const unlock = () => endPending(id);
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: unlock },
      {
        text: 'Archive permanently',
        style: 'destructive',
        onPress: () => {
          confirmed = true;
          void (async () => {
            try {
              await action();
            } finally {
              unlock();
            }
          })();
        },
      },
    ], {
      cancelable: true,
      onDismiss: () => {
        setTimeout(() => {
          if (!confirmed) unlock();
        }, 0);
      },
    });
  }

  function archiveSecret(secret: ConfidentialInstruction) {
    confirmArchive(secret.id, 'Archive permanently?', 'This item will leave the active list and cannot be restored.', async () => {
      try {
        await confidentialApi.deleteConfidential(secret.id);
        await load('silent');
      } catch (cause) {
        setNotice(authErrorMessage(cause, 'Could not archive secure information'));
      }
    });
  }

  async function auditSecret(secret: ConfidentialInstruction) {
    try {
      const rows = await confidentialApi.listConfidentialAudit(secret.id);
      setNotice(rows.length ? `${secret.instructionTitle}: ${rows.map((row) => row.actionType).join(', ')}` : 'No audit entries yet');
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not load the audit trail'));
    }
  }

  async function toggleGuide(instruction: FamilyInstruction) {
    if (!beginPending(instruction.id)) return;
    try {
      await instructionApi.updateInstruction(instruction.id, { isActive: !instruction.isActive });
      await load('silent');
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not update the guide'));
    } finally {
      endPending(instruction.id);
    }
  }

  function archiveGuide(instruction: FamilyInstruction) {
    confirmArchive(instruction.id, 'Archive permanently?', 'This guide will leave the active list and cannot be restored.', async () => {
      try {
        await instructionApi.deleteInstruction(instruction.id);
        await load('silent');
      } catch (cause) {
        setNotice(authErrorMessage(cause, 'Could not archive the guide'));
      }
    });
  }

  async function checkIn() {
    if (!beginPending('check-in')) return;
    setCheckingIn(true);
    try {
      await familyApi.checkIn();
      await load('silent');
      setNotice('Check-in saved');
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not save the check-in'));
    } finally {
      setCheckingIn(false);
      endPending('check-in');
    }
  }

  async function saveRule(input: LegacyRuleInput) {
    if (!beginPending('rule')) return;
    setSavingRule(true);
    setError(null);
    try {
      if (rule) await legacyApi.updateRule(rule.id, input);
      else await legacyApi.createRule(input);
      setRuleOpen(false);
      await load('silent');
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not save sharing preferences'));
    } finally {
      setSavingRule(false);
      endPending('rule');
    }
  }

  async function startHeir() {
    if (!beginPending('heir')) return;
    try {
      const assets = (await assetApi.listAssets()).filter((asset) => !asset.isDeleted);
      if (assets.length === 0) {
        setNotice('Add a family record before adding someone you care for.');
        return;
      }
      setHeirAssets(assets);
      if (assets.length === 1) {
        await openNomineeAsset(assets[0]);
        return;
      }
      setAssetPickerOpen(true);
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not load vault records'));
    } finally {
      endPending('heir');
    }
  }

  async function openNomineeAsset(asset: FinancialAsset) {
    setAssetPickerOpen(false);
    setNomineeError(null);
    setNomineeAsset(asset);
    try {
      setNominees(await assetApi.listNominees(asset.id));
    } catch (cause) {
      setNomineeError(authErrorMessage(cause, 'Could not load nominees'));
    }
  }

  async function saveNominee(name: string, share: string, nomineeId: string | null) {
    if (!nomineeAsset) return;
    setSavingNominee(true);
    setNomineeError(null);
    const input = {
      nomineeName: name,
      relationship: 'OTHER' as const,
      percentageShare: share ? Number(share) : null,
    };
    try {
      const saved = nomineeId
        ? await assetApi.updateNominee(nomineeAsset.id, nomineeId, input)
        : await assetApi.addNominee(nomineeAsset.id, input);
      setNominees((current) => nomineeId ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved]);
      await load('silent');
    } catch (cause) {
      setNomineeError(authErrorMessage(cause, 'Could not save the nominee'));
      throw cause;
    } finally {
      setSavingNominee(false);
    }
  }

  async function removeNominee(nominee: AssetNominee) {
    if (!nomineeAsset) return;
    try {
      await assetApi.deleteNominee(nomineeAsset.id, nominee.id);
      setNominees((current) => current.filter((item) => item.id !== nominee.id));
      await load('silent');
    } catch (cause) {
      setNomineeError(authErrorMessage(cause, 'Could not remove the nominee'));
    }
  }

  async function removeRule() {
    if (!rule || !beginPending('rule')) return;
    setSavingRule(true);
    setError(null);
    try {
      await legacyApi.deleteRule(rule.id);
      setRuleOpen(false);
      await load('silent');
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not remove sharing preferences'));
    } finally {
      setSavingRule(false);
      endPending('rule');
    }
  }

  async function openHelperPicker() {
    setHelperError(null);
    setHelperOpen(true);
    try {
      const members = await familyApi.listMembers();
      const already = new Set(executors.map((helper) => helper.id));
      setHelperMembers(members.filter((member) => !member.isDeleted && member.relationship !== 'SELF' && !already.has(member.id) && !member.isExecutor));
    } catch (cause) {
      setHelperMembers([]);
      setHelperError(authErrorMessage(cause, 'Could not load family members'));
    }
  }

  async function chooseHelper(member: FamilyMemberRecord) {
    if (savingHelper) return;
    setSavingHelper(true);
    setHelperError(null);
    try {
      await familyApi.updateMember(member.id, { isExecutor: true });
      setHelperOpen(false);
      await load('silent');
    } catch (cause) {
      setHelperError(authErrorMessage(cause, 'Could not add this trusted helper'));
    } finally {
      setSavingHelper(false);
    }
  }

  function createHelperContact() {
    setHelperOpen(false);
    router.push({ pathname: '/family', params: { create: 'executor' } });
  }

  const runNextStep = useCallback((action: LegacyNextStepAction) => {
    switch (action) {
      case 'rule':
        setError(null);
        setRuleOpen(true);
        break;
      case 'executor':
        void openHelperPicker();
        break;
      case 'secret':
        setEditingSecret(null);
        setError(null);
        setSecretOpen(true);
        break;
      case 'beneficiary':
        void startHeir();
        break;
      case 'guide':
        setEditingGuide(null);
        setError(null);
        setGuideOpen(true);
        break;
      case 'vault':
        router.push('/vault');
        break;
      case 'family':
        router.push('/family');
        break;
      default:
        break;
    }
  }, []);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <StitchHeader title="Legacy" />
      </View>
      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load('refresh')} tintColor={stitchColors.secondary} colors={[stitchColors.secondary]} />}>
        {notice ? <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.notice}>{notice}</Text> : null}
        {loading ? <Text accessibilityLiveRegion="polite" style={styles.notice}>Loading your family plan...</Text> : null}
        {ready ? (
        <>
        <LegacyPlanBanner
          armed={status?.armed ?? false}
          hasRule={rule != null}
          inactivityDays={rule?.inactivityDays ?? null}
          lastCheckInAt={lastCheckInAt}
          busy={checkingIn}
          onCheckIn={() => void checkIn()}
        />
        <LegacyPurpose />
        <LegacyStatusCard status={status} onOpenReadiness={() => setReadinessOpen(true)} />
        <LegacyNextStepCard step={nextStep} onPress={() => runNextStep(nextStep.action)} />
        <Pressable
          accessibilityRole="button"
          onPress={() => setPreviewOpen(true)}
          style={({ pressed }) => [styles.preview, pressed && styles.previewPressed]}>
          <MaterialSymbol ios="eye" android="visibility" size={19} color={stitchColors.secondary} />
          <Text style={styles.previewLabel}>Preview what your family would see</Text>
          <MaterialSymbol ios="arrow.right" android="arrow_forward" size={16} color={stitchColors.secondary} />
        </Pressable>
        <ReleaseConditions rule={rule} onEdit={() => { setError(null); setRuleOpen(true); }} />
        <LegacyModules
          instructions={instructions}
          secrets={secrets}
          armed={status?.armed ?? false}
          onAddGuide={() => { setEditingGuide(null); setError(null); setGuideOpen(true); }}
          onEditGuide={(instruction) => { setEditingGuide(instruction); setError(null); setGuideOpen(true); }}
          onToggleGuide={(instruction) => void toggleGuide(instruction)}
          onArchiveGuide={(instruction) => void archiveGuide(instruction)}
          onAddSecret={() => { setEditingSecret(null); setError(null); setSecretOpen(true); }}
          onEditSecret={(secret) => { setEditingSecret(secret); setError(null); setSecretOpen(true); }}
          onReleaseSecret={(secret) => void releaseSecret(secret)}
          onArchiveSecret={(secret) => void archiveSecret(secret)}
          onAuditSecret={(secret) => void auditSecret(secret)}
          pendingIds={pendingIds}
          beneficiaries={beneficiaries}
          executors={executors}
          onAddBeneficiary={() => void startHeir()}
          onAddExecutor={() => void openHelperPicker()}
        />
        </>
        ) : null}
      </ScrollView>
      <Modal visible={helperOpen} transparent animationType="fade" onRequestClose={() => setHelperOpen(false)}>
        <Pressable style={styles.pickerBackdrop} onPress={() => setHelperOpen(false)}>
          <Pressable style={[styles.pickerSheet, { paddingBottom: 20 + (Platform.OS === 'android' ? Math.max(insets.bottom, 48) : insets.bottom) }]} onPress={() => {}}>
            <Text style={styles.pickerTitle}>Add a trusted helper</Text>
            <Text style={styles.pickerDetail}>Choose someone already in your family, or add a new contact.</Text>
            {helperError ? <Text style={styles.notice}>{helperError}</Text> : null}
            <ScrollView style={styles.pickerList}>
              {helperMembers.length === 0 ? <Text style={styles.pickerDetail}>No other family members to choose yet.</Text> : null}
              {helperMembers.map((member) => (
                <Pressable
                  key={member.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${member.fullName} as a trusted helper`}
                  disabled={savingHelper}
                  onPress={() => void chooseHelper(member)}
                  style={styles.pickerRow}>
                  <Text style={styles.pickerName}>{member.fullName}</Text>
                  <Text style={styles.pickerDetail}>{relationshipText(member)}</Text>
                </Pressable>
              ))}
            </ScrollView>
            <Pressable accessibilityRole="button" onPress={createHelperContact} style={styles.helperCreate}>
              <Text style={styles.helperCreateLabel}>Create a new contact</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
      <Modal visible={assetPickerOpen} transparent animationType="fade" onRequestClose={() => setAssetPickerOpen(false)}>
        <Pressable style={styles.pickerBackdrop} onPress={() => setAssetPickerOpen(false)}>
          <Pressable style={styles.pickerSheet} onPress={() => {}}>
            <Text style={styles.pickerTitle}>Choose a family record</Text>
            <Text style={styles.pickerDetail}>Link someone you care for to one of your saved records.</Text>
            <ScrollView style={styles.pickerList}>
              {heirAssets.map((asset) => (
                <Pressable key={asset.id} accessibilityRole="button" accessibilityLabel={`Link someone you care for to ${asset.assetName}`} onPress={() => void openNomineeAsset(asset)} style={styles.pickerRow}>
                  <Text style={styles.pickerName}>{asset.assetName}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
      <NomineeSheet
        visible={nomineeAsset != null}
        assetName={nomineeAsset?.assetName ?? ''}
        nominees={nominees}
        busy={savingNominee}
        error={nomineeError}
        onClose={() => setNomineeAsset(null)}
        onSave={saveNominee}
        onRemove={(nominee) => void removeNominee(nominee)}
      />
      <LegacyReadinessModal visible={readinessOpen} onClose={() => setReadinessOpen(false)} status={status} />
      <FamilyExperienceSheet
        visible={previewOpen}
        onClose={() => setPreviewOpen(false)}
        guides={instructions}
        secrets={secrets}
        beneficiaries={beneficiaries}
        executors={executors}
        rule={rule}
      />
      <InstructionSheet
        visible={guideOpen}
        heading={editingGuide ? 'Edit family instruction' : 'Add family instruction'}
        saveLabel={editingGuide ? 'Save changes' : 'Save instruction'}
        initial={guideDraft}
        busy={savingGuide}
        error={error}
        onClose={() => { setGuideOpen(false); setEditingGuide(null); }}
        onSave={(draft) => void saveGuide(draft)}
      />
      <InstructionSheet
        visible={secretOpen}
        heading={editingSecret ? 'Edit secure information' : 'Add secure information'}
        saveLabel={editingSecret ? 'Save changes' : 'Save'}
        initial={secretDraft}
        triggers={releaseTriggers}
        busy={savingSecret}
        error={error}
        onClose={() => { setSecretOpen(false); setEditingSecret(null); }}
        onSave={(draft) => void saveSecret(draft)}
      />
      <RuleSheet
        visible={ruleOpen}
        rule={rule}
        busy={savingRule}
        error={error}
        onClose={() => setRuleOpen(false)}
        onSave={(input) => void saveRule(input)}
        onDelete={rule ? () => void removeRule() : undefined}
      />
    </View>
  );
}

function secretToDraft(secret: ConfidentialInstruction): InstructionDraft {
  const category = (instructionCategories as readonly string[]).includes(secret.instructionCategory)
    ? secret.instructionCategory as InstructionCategory
    : 'FAMILY';
  const releaseTrigger = (releaseTriggers as readonly string[]).includes(secret.releaseTrigger) ? secret.releaseTrigger : 'MANUAL';
  return {
    title: secret.instructionTitle,
    instructionText: secret.instructionText ?? '',
    category,
    releaseTrigger,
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
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 32,
    gap: 16,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: 'rgba(161, 62, 40, 0.3)',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  notice: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    color: stitchColors.onSurfaceVariant,
  },
  previewPressed: {
    backgroundColor: 'rgba(255, 218, 210, 0.5)',
    borderColor: stitchColors.secondary,
  },
  previewLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: stitchColors.secondary,
  },
  pickerBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(27, 28, 26, 0.4)',
  },
  pickerSheet: {
    maxHeight: '70%',
    gap: 8,
    padding: 20,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: stitchColors.surface,
  },
  pickerTitle: {
    fontFamily: stitchFontFamily,
    fontSize: 20,
    fontWeight: '700',
    color: stitchColors.onSurface,
  },
  pickerDetail: {
    fontFamily: stitchFontFamily,
    fontSize: 13,
    color: stitchColors.onSurfaceVariant,
  },
  pickerList: {
    flexGrow: 0,
  },
  pickerRow: {
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: stitchColors.outlineVariant,
  },
  pickerName: {
    fontFamily: stitchFontFamily,
    fontSize: 16,
    fontWeight: '600',
    color: stitchColors.onSurface,
  },
  helperCreate: {
    marginTop: 8,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: stitchColors.secondary,
  },
  helperCreateLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 15,
    fontWeight: '700',
    color: stitchColors.secondary,
  },
});
