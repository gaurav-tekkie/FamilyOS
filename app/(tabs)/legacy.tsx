import { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { StitchHeader } from '@/components/stitch/StitchHeader';
import { ScreenNotice } from '@/components/ui/ScreenNotice';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { useTabScroll } from '@/lib/navigation/tab-scroll';
import { authErrorMessage } from '@/lib/auth/errors';
import * as legacyApi from '@/lib/legacy/api';
import { confirmationForLegacyAction, legacyBiometricReady } from '@/lib/legacy/confirm';
import { simulationStatus } from '@/lib/legacy/simulation';
import type { LegacyPlanSetup, LegacyVerification, RecipientCatalog } from '@/lib/legacy/api';

const TEAL = '#0B4D47';
const TEAL_SOFT = '#E5F3F0';
const TEAL_CARD = '#F3FAF8';
const AMBER_BG = '#FFF6E4';
const AMBER = '#B45309';
const INFO_BG = '#EAF3FB';
const INFO = '#1D4E89';

export default function LegacyScreen() {
  const { ref: scrollRef, onScroll } = useTabScroll('legacy');
  const [setup, setSetup] = useState<LegacyPlanSetup | null>(null);
  const [verification, setVerification] = useState<LegacyVerification | null>(null);
  const [catalog, setCatalog] = useState<RecipientCatalog | null>(null);
  const [learnOpen, setLearnOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [activatePassword, setActivatePassword] = useState('');
  const [activating, setActivating] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingConcern, setPendingConcern] = useState<'dispute' | 'mistake' | null>(null);
  const [responding, setResponding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [simulationOn, setSimulationOn] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [biometricReady, setBiometricReady] = useState(false);
  const [biometricName, setBiometricName] = useState('biometrics');
  const loadId = useRef(0);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'initial') => {
    const current = ++loadId.current;
    if (mode === 'refresh') setRefreshing(true);
    try {
      const [nextSetup, nextVerification, nextCatalog] = await Promise.all([
        legacyApi.readLegacySetup().catch(() => null),
        legacyApi.verificationStatus().catch(() => null),
        legacyApi.recipientCatalog().catch(() => null),
      ]);
      if (current !== loadId.current) return;
      if (__DEV__) {
        const simulation = await simulationStatus().catch(() => null);
        if (current === loadId.current) setSimulationOn(Boolean(simulation?.enabled && simulation.authorized));
      }
      setSetup(nextSetup);
      setVerification(nextVerification);
      setCatalog(nextCatalog);
    } catch (cause) {
      if (current !== loadId.current) return;
      setNotice(authErrorMessage(cause, 'Could not load your Legacy plan'));
    } finally {
      if (current === loadId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
    void legacyBiometricReady().then((status) => {
      setBiometricReady(status.ready);
      setBiometricName(status.label);
    });
  }, [load]));

  const canManage = catalog?.canManage !== false;
  const showDashboard = canManage && Boolean(setup?.confirmedAt || setup?.hasExistingPlan);
  const prepared = catalog?.items.filter((item) => item.recipients.length > 0).length ?? 0;
  const recipients = new Set(catalog?.items.flatMap((item) => item.recipients.map((recipient) => recipient.memberId)) ?? []).size;
  const helpers = verification?.eligibleHelperCount ?? 0;
  const remaining = setup?.completeness.remainingCount ?? 0;
  const status = planStatus(verification, setup, prepared);
  const releaseActive = verification?.automaticReleaseActive === true;
  const needsActivation = setup?.ruleStatus === 'PAUSED' || setup?.ruleStatus === 'DISABLED';

  async function checkIn() {
    if (verification?.needsPassword && password.trim() === '') {
      setNotice('Enter your password to confirm you are OK.');
      return;
    }
    try {
      await legacyApi.confirmLegacyCheckIn(verification?.needsPassword ? password : undefined);
      setPassword('');
      await load();
      setNotice('Check-in saved.');
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not save the check-in'));
    }
  }

  async function activatePlan() {
    setActivating(true);
    try {
      const confirmation = await confirmationForLegacyAction('Activate plan checks', activatePassword);
      await legacyApi.activateLegacySetup(confirmation);
      setActivatePassword('');
      await load();
      setNotice('Plan checks are on. Nothing has been shared.');
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not activate this plan'));
    } finally {
      setActivating(false);
    }
  }

  async function removePlan() {
    setDeleting(true);
    try {
      const confirmation = await confirmationForLegacyAction('Delete this Legacy plan', deletePassword);
      await legacyApi.deleteLegacyPlan(confirmation);
      setDeletePassword('');
      setDeleteOpen(false);
      setSettingsOpen(false);
      await load();
      setNotice('Legacy plan deleted. Your records and instructions are still saved.');
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not delete the Legacy plan'));
    } finally {
      setDeleting(false);
    }
  }

  function startConcern(kind: 'dispute' | 'mistake') {
    if (password.trim() === '') {
      setNotice('Enter your password to respond.');
      return;
    }
    setPendingConcern(kind);
  }

  async function raiseConcern() {
    const requestId = verification?.disputeRequestId ?? verification?.requestId;
    if (!requestId || responding) return;
    setResponding(true);
    try {
      await legacyApi.respondToVerification(requestId, 'DISPUTE', password);
      setPassword('');
      setPendingConcern(null);
      await load();
      setNotice('Concern recorded. The Legacy process has been paused.');
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not record the concern'));
    } finally {
      setResponding(false);
    }
  }

  async function reportMistake() {
    const requestId = verification?.ownDisputedRequestId;
    if (!requestId || responding) return;
    setResponding(true);
    try {
      await legacyApi.reportDisputeMistake(requestId, password);
      setPassword('');
      setPendingConcern(null);
      await load();
      setNotice('Mistake reported. Your report has been saved. The Legacy process remains paused.');
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not save the mistake report'));
    } finally {
      setResponding(false);
    }
  }

  async function approveRequest() {
    const requestId = verification?.requestId;
    if (!requestId || responding) return;
    if (password.trim() === '') {
      setNotice('Enter your password to respond.');
      return;
    }
    setResponding(true);
    try {
      await legacyApi.respondToVerification(requestId, 'APPROVE', password);
      setPassword('');
      await load();
      setNotice('Approval saved. Nothing was shared yet.');
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not save the response'));
    } finally {
      setResponding(false);
    }
  }

  return (
    <View style={styles.screen}>
      <StitchHeader title="Legacy" />
      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load('refresh')} tintColor={TEAL} />}>
        {simulationOn ? (
          <View style={styles.simulationBanner}>
            <Text style={styles.simulationTitle}>Legacy Simulation</Text>
            <Text style={styles.body}>Test data only. No real information will be released.</Text>
          </View>
        ) : null}
        {loading ? <Text style={styles.body}>Loading your Legacy plan...</Text> : null}
        {!loading && !canManage ? (
          <View style={styles.welcomeCard}>
            <Text style={styles.pageTitle}>Legacy</Text>
            <Text style={styles.body}>An adult household member with their own account can prepare a personal Legacy plan. If a check-in needs you, it will appear below.</Text>
          </View>
        ) : null}
        {!loading && canManage && !showDashboard ? (
          <View style={styles.welcomeCard}>
            <Text style={styles.kicker}>Welcome to Legacy</Text>
            <Text style={styles.pageTitle}>Keep What Matters Within Reach</Text>
            <Text style={styles.body}>Keep your important information and instructions ready for the people you trust.</Text>
            <Text style={styles.body}>Choose what they can access and when. Your private information stays protected until your release plan is verified.</Text>
            <Benefit title="Keep things organized" detail="Bring your important accounts, documents, and instructions together." />
            <Benefit title="Choose who receives what" detail="Decide which people should have access to specific information." />
            <Benefit title="Stay in control" detail="Your information stays private until the required verification process is complete." />
            {learnOpen ? (
              <Text style={styles.body}>You choose the records, the people, and the helpers. Saving the plan does not share anything. If a check-in is missed, Family OS tries to contact you before any release check can finish.</Text>
            ) : null}
            <Pressable accessibilityRole="button" style={styles.primary} onPress={() => router.push('/legacy-setup')}>
              <Text style={styles.primaryLabel}>{setup && setup.currentStep > 1 ? 'Continue My Legacy Plan' : 'Create My Legacy Plan'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" style={styles.secondarySolo} onPress={() => setLearnOpen((open) => !open)}>
              <Text style={styles.secondaryLabel}>Learn How It Works</Text>
            </Pressable>
          </View>
        ) : null}
        {!loading && showDashboard ? (
          <>
            <View style={styles.hero}>
              <View style={styles.heroCopy}>
                <Text style={styles.pageTitle}>Legacy</Text>
                <Text style={styles.heroLead}>Keep what matters within reach.</Text>
                <Text style={styles.heroDetail}>Prepare your important information, choose who can access it, and make sure your family has clear guidance when they need it most.</Text>
              </View>
              <View style={styles.heroArt} accessibilityElementsHidden>
                <View style={styles.heroLeaf}>
                  <MaterialSymbol ios="leaf.fill" android="eco" size={22} color="#3D8B74" />
                </View>
                <View style={styles.heroShield}>
                  <MaterialSymbol ios="checkmark.shield.fill" android="verified_user" size={28} color="#E8B84A" />
                </View>
                <View style={styles.heroPeople}>
                  <MaterialSymbol ios="person.3.fill" android="family_restroom" size={26} color={TEAL} />
                </View>
              </View>
            </View>

            <View style={styles.statusCard}>
              <View style={styles.statusTop}>
                <View style={styles.statusCheck}>
                  <MaterialSymbol ios="checkmark" android="check" size={18} color="#FFFFFF" />
                </View>
                <View style={styles.statusCopy}>
                  <Text style={styles.statusTitle}>{status.headline}</Text>
                  <Text style={styles.statusDetail}>{status.detail}</Text>
                </View>
                <View style={styles.statusBadge}>
                  <Text style={styles.statusBadgeLabel}>{status.label}</Text>
                </View>
              </View>
              <View style={styles.statRow}>
                <Stat iconIos="calendar" iconAndroid="calendar_month" label="Last check-in" value={formatCheckIn(verification?.lastOwnerCheckInAt ?? null)} />
                <Stat iconIos="person.2.fill" iconAndroid="group" label="Trusted helpers" value={`${helpers} of 2 selected`} />
                <Stat iconIos="lock.fill" iconAndroid="lock" label="Automated release" value={releaseActive ? 'Active' : 'Not active'} />
              </View>
            </View>

            {needsActivation ? (
              <View style={styles.statusCard}>
                <Text style={styles.statusTitle}>Your plan is saved and paused</Text>
                <Text style={styles.statusDetail}>Nothing has been shared. Review your helpers and recipients, then activate plan checks when you are ready. Activation does not release any information.</Text>
                <Text style={styles.statusDetail}>{biometricReady ? `Confirm with ${biometricName}, or enter your password.` : 'Enter your password to activate plan checks.'}</Text>
                <TextInput
                  accessibilityLabel="Password to activate plan checks"
                  secureTextEntry
                  value={activatePassword}
                  onChangeText={setActivatePassword}
                  placeholder="Password"
                  placeholderTextColor={stitchColors.onSurfaceVariant}
                  style={styles.input}
                />
                <Pressable accessibilityRole="button" style={styles.primary} onPress={() => void activatePlan()} disabled={activating}>
                  <Text style={styles.primaryLabel}>{activating ? 'Activating...' : biometricReady && activatePassword.trim() === '' ? `Activate with ${biometricName}` : 'Activate plan checks'}</Text>
                </Pressable>
              </View>
            ) : null}

            {verification?.needsCheckIn ? (
              <TextInput
                accessibilityLabel="Password to confirm you are OK"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                placeholderTextColor={stitchColors.onSurfaceVariant}
                style={styles.input}
              />
            ) : null}

            <Pressable accessibilityRole="button" style={styles.primary} onPress={() => void checkIn()}>
              <MaterialSymbol ios="checkmark" android="check" size={18} color="#FFFFFF" />
              <Text style={styles.primaryLabel}>{"I'm OK - Check In"}</Text>
            </Pressable>
            <View style={styles.actionRow}>
              <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => router.push('/legacy-review')}>
                <MaterialSymbol ios="eye" android="visibility" size={18} color={TEAL} />
                <Text style={styles.secondaryLabel}>Review My Plan</Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => router.push('/legacy-setup')}>
                <MaterialSymbol ios="pencil" android="edit" size={18} color={TEAL} />
                <Text style={styles.secondaryLabel}>Update My Plan</Text>
              </Pressable>
            </View>

            <NavRow
              iconIos="doc.text.fill"
              iconAndroid="description"
              tint="#D7EBE7"
              iconColor={TEAL}
              title="My Information"
              detail={`${prepared} item${prepared === 1 ? '' : 's'} prepared (accounts, insurance, instructions)`}
              onPress={() => router.push('/legacy-review')}
            />
            <NavRow
              iconIos="person.2.fill"
              iconAndroid="group"
              tint="#E7E4F6"
              iconColor="#5B4B8A"
              title="People I've Chosen"
              detail={recipients === 1 ? '1 recipient selected to receive my information' : `${recipients} recipients selected to receive my information`}
              onPress={() => router.push('/legacy-setup?step=4')}
            />
            <NavRow
              iconIos="checkmark.shield.fill"
              iconAndroid="verified_user"
              tint="#F8E6C8"
              iconColor="#B45309"
              title="Trusted Helpers"
              detail={`${helpers} of 2 required helpers selected`}
              onPress={() => router.push('/legacy-setup?step=5')}
            />

            {remaining > 0 ? (
              <View style={styles.warnCard}>
                <View style={styles.warnHead}>
                  <MaterialSymbol ios="exclamationmark.triangle.fill" android="warning" size={20} color={AMBER} />
                  <Text style={styles.warnTitle}>{`${remaining} item${remaining === 1 ? '' : 's'} haven't been prepared for Legacy access.`}</Text>
                </View>
                <Text style={styles.warnDetail}>You can review them whenever you like. Nothing is added unless you choose it.</Text>
                <View style={styles.actionRow}>
                  <Pressable accessibilityRole="button" style={styles.warnPrimary} onPress={() => router.push('/legacy-setup?step=8')}>
                    <Text style={styles.primaryLabel}>Review Items</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" style={styles.warnSecondary} onPress={() => router.push('/legacy-setup?step=8')}>
                    <Text style={styles.secondaryLabel}>Keep Private</Text>
                  </Pressable>
                </View>
              </View>
            ) : null}

            <View style={styles.infoCard}>
              <MaterialSymbol ios="info.circle.fill" android="info" size={20} color={INFO} />
              <View style={styles.infoCopy}>
                <Text style={styles.infoTitle}>{releaseActive ? 'Automatic release is active.' : 'Automated release is not active.'}</Text>
                <Text style={styles.infoDetail}>
                  {releaseActive
                    ? 'A verified release can share only the items you named, and only after every release check is satisfied.'
                    : 'Your plan is saved. Automated release is not active. Information is shared only after a verified release, helper approvals, and the final confirmation window.'}
                </Text>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              style={styles.settingsToggle}
              onPress={() => {
                setSettingsOpen((open) => !open);
                setDeleteOpen(false);
                setDeletePassword('');
              }}>
              <MaterialSymbol ios="gearshape" android="settings" size={18} color={stitchColors.onSurfaceVariant} />
              <Text style={styles.settingsLabel}>Plan settings</Text>
            </Pressable>
            {settingsOpen ? (
              <View style={styles.settingsCard}>
                {!deleteOpen ? (
                  <Pressable accessibilityRole="button" onPress={() => { setDeleteOpen(true); setNotice(null); }}>
                    <Text style={styles.dangerLabel}>Delete My Plan</Text>
                    <Text style={styles.settingsHint}>Remove this saved plan. Your records stay.</Text>
                  </Pressable>
                ) : (
                  <View style={styles.deleteBox}>
                    <Text style={styles.body}>Delete this saved plan? Your records and instructions stay. People named on the plan lose the access it gave them. Copies they already downloaded stay with them.</Text>
                    <Text style={styles.body}>{biometricReady ? `Confirm with ${biometricName}, or enter your password.` : 'Enter your password to delete this plan.'}</Text>
                    <TextInput
                      accessibilityLabel="Password to delete this Legacy plan"
                      secureTextEntry
                      value={deletePassword}
                      onChangeText={setDeletePassword}
                      placeholder="Password"
                      placeholderTextColor={stitchColors.onSurfaceVariant}
                      style={styles.input}
                    />
                    <Pressable accessibilityRole="button" disabled={deleting} style={styles.danger} onPress={() => void removePlan()}>
                      <Text style={styles.dangerButtonLabel}>{deleting ? 'Deleting…' : biometricReady && deletePassword.trim() === '' ? `Delete with ${biometricName}` : 'Confirm delete'}</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={deleting} style={styles.secondarySolo} onPress={() => { setDeleteOpen(false); setDeletePassword(''); }}>
                      <Text style={styles.secondaryLabel}>Cancel</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ) : null}
          </>
        ) : null}
        {verification?.requestId || verification?.disputeRequestId || verification?.ownDisputedRequestId ? (
          <View style={styles.welcomeCard}>
            <Text style={styles.cardTitle}>A Legacy check-in needs your response</Text>
            <Text style={styles.body}>Nothing is shared from this message.</Text>
            {verification.disputeCorrection ? (
              <Text style={styles.body}>Mistake reported. The Legacy process remains paused.</Text>
            ) : null}
            <TextInput
              accessibilityLabel="Password to respond to the Legacy check-in"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor={stitchColors.onSurfaceVariant}
              style={styles.input}
            />
            {pendingConcern === 'dispute' ? (
              <ConcernDialog
                title="Raise a concern?"
                message="This will pause the Legacy verification process. No information will be released while the concern is being reviewed."
                confirmLabel={responding ? 'Raising concern...' : 'Raise Concern'}
                busy={responding}
                onBack={() => { if (!responding) setPendingConcern(null); }}
                onConfirm={() => void raiseConcern()}
              />
            ) : pendingConcern === 'mistake' ? (
              <ConcernDialog
                title="Report a mistake?"
                message="You can tell Family OS that your concern was submitted accidentally. The Legacy process will remain paused until the concern is safely reviewed."
                confirmLabel={responding ? 'Reporting...' : 'Report Mistake'}
                busy={responding}
                onBack={() => { if (!responding) setPendingConcern(null); }}
                onConfirm={() => void reportMistake()}
              />
            ) : (
              <>
                {verification.requestId ? (
                  <Pressable accessibilityRole="button" disabled={responding} style={styles.primary} onPress={() => void approveRequest()}>
                    <Text style={styles.primaryLabel}>{responding ? 'Saving...' : 'Approve'}</Text>
                  </Pressable>
                ) : null}
                {verification.disputeRequestId || verification.requestId ? (
                  <Pressable accessibilityRole="button" disabled={responding} style={styles.secondarySolo} onPress={() => startConcern('dispute')}>
                    <Text style={styles.secondaryLabel}>Dispute</Text>
                  </Pressable>
                ) : null}
                {verification.ownDisputedRequestId && !verification.disputeCorrection ? (
                  <Pressable accessibilityRole="button" disabled={responding} style={styles.secondarySolo} onPress={() => startConcern('mistake')}>
                    <Text style={styles.secondaryLabel}>I raised this concern by mistake</Text>
                  </Pressable>
                ) : null}
              </>
            )}
          </View>
        ) : null}
      </ScrollView>
      {notice ? <ScreenNotice message={notice} onDismiss={() => setNotice(null)} /> : null}
    </View>
  );
}

function planStatus(verification: LegacyVerification | null, setup: LegacyPlanSetup | null, prepared: number) {
  const state = verification?.state;
  if (state === 'ON_HOLD') {
    return { label: 'On Hold', headline: 'Your plan is on hold', detail: 'This check is paused. Nothing new has been shared.' };
  }
  if (state === 'GRACE_PERIOD' || state === 'AWAITING_HELPER_APPROVAL' || state === 'FINAL_NOTICE') {
    return { label: 'In Progress', headline: 'Verification is in progress', detail: 'A check is underway. Your private information stays protected until every release check is satisfied.' };
  }
  if (state === 'RELEASED') {
    return { label: 'Released', headline: 'Your plan has been released', detail: 'Only the items you named are available to the people you chose.' };
  }
  if (!setup?.confirmedAt && !setup?.hasExistingPlan) {
    return { label: 'Needs Setup', headline: 'Your plan is not saved yet', detail: 'Create your Legacy plan to organize information for the people you trust.' };
  }
  if ((verification?.eligibleHelperCount ?? 0) >= 2 && (verification?.requiredApprovals ?? 0) >= 2 && prepared > 0) {
    return {
      label: 'Ready',
      headline: 'Your Legacy Plan is Ready',
      detail: `${prepared} important item${prepared === 1 ? ' is' : 's are'} organized for the people you trust.`,
    };
  }
  return {
    label: 'Prepared',
    headline: 'Your Legacy Plan is Prepared',
    detail: `${prepared} important item${prepared === 1 ? ' is' : 's are'} organized for the people you trust.`,
  };
}

function formatCheckIn(value: string | null): string {
  if (!value) return 'Not yet';
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function ConcernDialog({
  title,
  message,
  confirmLabel,
  busy,
  onBack,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  busy: boolean;
  onBack: () => void;
  onConfirm: () => void;
}) {
  return (
    <View style={styles.welcomeCard}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.body}>{message}</Text>
      <Pressable accessibilityRole="button" disabled={busy} style={styles.secondarySolo} onPress={onBack}>
        <Text style={styles.secondaryLabel}>Go Back</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} style={styles.primary} onPress={onConfirm}>
        <Text style={styles.primaryLabel}>{confirmLabel}</Text>
      </Pressable>
    </View>
  );
}

function Benefit({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={styles.benefit}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.body}>{detail}</Text>
    </View>
  );
}

function Stat({
  iconIos,
  iconAndroid,
  label,
  value,
}: {
  iconIos: 'calendar' | 'person.2.fill' | 'lock.fill';
  iconAndroid: 'calendar_month' | 'group' | 'lock';
  label: string;
  value: string;
}) {
  return (
    <View style={styles.stat}>
      <MaterialSymbol ios={iconIos} android={iconAndroid} size={18} color={TEAL} />
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statValue}>{value}</Text>
    </View>
  );
}

function NavRow({
  iconIos,
  iconAndroid,
  tint,
  iconColor,
  title,
  detail,
  onPress,
}: {
  iconIos: 'doc.text.fill' | 'person.2.fill' | 'checkmark.shield.fill';
  iconAndroid: 'description' | 'group' | 'verified_user';
  tint: string;
  iconColor: string;
  title: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" style={styles.navRow} onPress={onPress}>
      <View style={[styles.navIcon, { backgroundColor: tint }]}>
        <MaterialSymbol ios={iconIos} android={iconAndroid} size={20} color={iconColor} />
      </View>
      <View style={styles.navCopy}>
        <Text style={styles.navTitle}>{title}</Text>
        <Text style={styles.navDetail}>{detail}</Text>
      </View>
      <MaterialSymbol ios="chevron.right" android="chevron_right" size={20} color={stitchColors.outline} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stitchColors.surface },
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 48, gap: 12 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  heroCopy: { flex: 1, minWidth: 0, gap: 4 },
  heroLead: { color: stitchColors.onSurface, fontFamily: stitchFontFamily, fontSize: 16, lineHeight: 22, fontWeight: '600' },
  heroDetail: { color: stitchColors.onSurfaceVariant, fontFamily: stitchFontFamily, fontSize: 13, lineHeight: 18 },
  heroArt: { width: 92, height: 84, justifyContent: 'center' },
  heroLeaf: { position: 'absolute', right: 0, top: 8 },
  heroShield: { position: 'absolute', right: 28, top: 0 },
  heroPeople: { position: 'absolute', right: 18, bottom: 4 },
  welcomeCard: { backgroundColor: TEAL_CARD, borderRadius: 20, padding: 18, gap: 10, borderWidth: 1, borderColor: '#D5E8E4' },
  statusCard: { backgroundColor: TEAL_SOFT, borderRadius: 20, padding: 16, gap: 14 },
  statusTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  statusCheck: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#1F8A70', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  statusCopy: { flex: 1, minWidth: 0, gap: 4 },
  statusTitle: { color: stitchColors.onSurface, fontFamily: stitchFontFamily, fontSize: 20, lineHeight: 26, fontWeight: '700' },
  statusDetail: { color: '#1F3D38', fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 21, fontWeight: '500' },
  statusBadge: { backgroundColor: '#CDE8E1', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  statusBadgeLabel: { color: TEAL, fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700' },
  statRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 14, paddingVertical: 10, paddingHorizontal: 8, gap: 4, alignItems: 'center' },
  statLabel: { color: '#3D4F4B', fontFamily: stitchFontFamily, fontSize: 12, lineHeight: 16, fontWeight: '600', textAlign: 'center' },
  statValue: { color: stitchColors.onSurface, fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 18, fontWeight: '700', textAlign: 'center' },
  pageTitle: { color: stitchColors.onSurface, fontFamily: stitchFontFamily, fontSize: 32, lineHeight: 38, fontWeight: '700' },
  cardTitle: { color: stitchColors.onSurface, fontFamily: stitchFontFamily, fontSize: 17, fontWeight: '700' },
  body: { color: stitchColors.onSurfaceVariant, fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 22 },
  kicker: { color: TEAL, fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700' },
  simulationBanner: { backgroundColor: '#FFF6E4', borderRadius: 16, padding: 14, gap: 4, borderWidth: 1, borderColor: '#E7C98A' },
  simulationTitle: { color: '#B45309', fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700' },
  benefit: { gap: 2, paddingTop: 4 },
  primary: { backgroundColor: TEAL, borderRadius: 14, minHeight: 48, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8 },
  primaryLabel: { color: '#FFFFFF', fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 10 },
  secondary: { flex: 1, borderRadius: 14, minHeight: 46, paddingVertical: 10, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, borderWidth: 1.5, borderColor: TEAL, backgroundColor: '#FFFFFF' },
  secondarySolo: { borderRadius: 14, minHeight: 46, paddingVertical: 10, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6, borderWidth: 1.5, borderColor: TEAL, backgroundColor: '#FFFFFF' },
  secondaryLabel: { color: TEAL, fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '700' },
  navRow: { backgroundColor: '#FFFFFF', borderRadius: 16, paddingVertical: 14, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: '#E7E2D8' },
  navIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  navCopy: { flex: 1, minWidth: 0, gap: 2 },
  navTitle: { color: stitchColors.onSurface, fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700' },
  navDetail: { color: stitchColors.onSurfaceVariant, fontFamily: stitchFontFamily, fontSize: 13, lineHeight: 18 },
  warnCard: { backgroundColor: AMBER_BG, borderRadius: 16, padding: 14, gap: 10, borderWidth: 1, borderColor: '#F0D7A8' },
  warnHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  warnTitle: { flex: 1, color: stitchColors.onSurface, fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  warnDetail: { color: '#5C4A32', fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 20 },
  warnPrimary: { flex: 1, backgroundColor: TEAL, borderRadius: 12, minHeight: 42, alignItems: 'center', justifyContent: 'center' },
  warnSecondary: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 12, minHeight: 42, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: TEAL },
  infoCard: { backgroundColor: INFO_BG, borderRadius: 16, padding: 14, flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  infoCopy: { flex: 1, minWidth: 0, gap: 4 },
  infoTitle: { color: INFO, fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700' },
  infoDetail: { color: '#2C4A6E', fontFamily: stitchFontFamily, fontSize: 13, lineHeight: 19 },
  settingsToggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 },
  settingsLabel: { color: stitchColors.onSurfaceVariant, fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '600' },
  settingsCard: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: '#E7E2D8' },
  settingsHint: { color: stitchColors.onSurfaceVariant, fontFamily: stitchFontFamily, fontSize: 13, marginTop: 2 },
  dangerLabel: { color: stitchColors.error, fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700' },
  deleteBox: { gap: 8 },
  danger: { backgroundColor: stitchColors.error, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  dangerButtonLabel: { color: '#FFFFFF', fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700' },
  input: { borderWidth: 1, borderColor: stitchColors.outlineVariant, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, color: stitchColors.onSurface, backgroundColor: '#FFFFFF' },
});
