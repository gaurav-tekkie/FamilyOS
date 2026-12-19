import { useCallback, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StitchHeader } from '@/components/stitch/StitchHeader';
import { ScreenNotice } from '@/components/ui/ScreenNotice';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { useTabScroll } from '@/lib/navigation/tab-scroll';
import { authErrorMessage } from '@/lib/auth/errors';
import * as legacyApi from '@/lib/legacy/api';
import type { LegacyPlanSetup, LegacyVerification, RecipientCatalog } from '@/lib/legacy/api';

export default function LegacyScreen() {
  const insets = useSafeAreaInsets();
  const { ref: scrollRef, onScroll } = useTabScroll('legacy');
  const [setup, setSetup] = useState<LegacyPlanSetup | null>(null);
  const [verification, setVerification] = useState<LegacyVerification | null>(null);
  const [catalog, setCatalog] = useState<RecipientCatalog | null>(null);
  const [learnOpen, setLearnOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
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
  }, [load]));

  const canManage = catalog?.canManage !== false;
  const showDashboard = canManage && Boolean(setup?.confirmedAt || setup?.hasExistingPlan);
  const prepared = catalog?.items.filter((item) => item.recipients.length > 0).length ?? 0;
  const recipients = new Set(catalog?.items.flatMap((item) => item.recipients.map((recipient) => recipient.memberId)) ?? []).size;
  const helpers = verification?.eligibleHelperCount ?? 0;
  const status = planStatus(verification, setup, prepared);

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

  async function removePlan() {
    if (deletePassword.trim() === '') {
      setNotice('Enter your password to delete this plan.');
      return;
    }
    setDeleting(true);
    try {
      await legacyApi.deleteLegacyPlan(deletePassword);
      setDeletePassword('');
      setDeleteOpen(false);
      await load();
      setNotice('Legacy plan deleted. Your records and instructions are still saved.');
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not delete the Legacy plan'));
    } finally {
      setDeleting(false);
    }
  }

  async function respond(decision: 'APPROVE' | 'DISPUTE') {
    const requestId = decision === 'DISPUTE' ? verification?.disputeRequestId ?? verification?.requestId : verification?.requestId;
    if (!requestId) return;
    if (password.trim() === '') {
      setNotice('Enter your password to respond.');
      return;
    }
    try {
      await legacyApi.respondToVerification(requestId, decision, password);
      setPassword('');
      await load();
      setNotice(decision === 'APPROVE' ? 'Confirmation saved. Nothing was shared yet.' : 'This release attempt is stopped. Nothing was shared.');
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not save the response'));
    }
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <StitchHeader title="Legacy" />
      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load('refresh')} tintColor={stitchColors.secondary} />}>
        {loading ? <Text style={styles.body}>Loading your Legacy plan...</Text> : null}
        {!loading && !canManage ? (
          <View style={styles.card}>
            <Text style={styles.title}>Legacy</Text>
            <Text style={styles.body}>An adult household member with their own account can prepare a personal Legacy plan. If a check-in needs you, it will appear below.</Text>
          </View>
        ) : null}
        {!loading && canManage && !showDashboard ? (
          <View style={styles.card}>
            <Text style={styles.kicker}>Welcome to Legacy</Text>
            <Text style={styles.title}>Keep What Matters Within Reach</Text>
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
            <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => setLearnOpen((open) => !open)}>
              <Text style={styles.secondaryLabel}>Learn How It Works</Text>
            </Pressable>
          </View>
        ) : null}
        {!loading && showDashboard ? (
          <>
            <Text style={styles.title}>Your Legacy Plan</Text>
            <Text style={styles.body}>Your important information is organized for the people you trust.</Text>
            <View style={styles.card}>
              <Text style={styles.kicker}>Plan Status: {status.label}</Text>
              <Text style={styles.body}>{status.detail}</Text>
              <Text style={styles.meta}>Last check-in {verification?.lastOwnerCheckInAt ? new Date(verification.lastOwnerCheckInAt).toLocaleDateString() : 'not recorded yet'}</Text>
              <Text style={styles.meta}>{prepared} item{prepared === 1 ? '' : 's'} prepared</Text>
              <Text style={styles.meta}>{helpers} of 2 trusted helpers ready</Text>
              <Text style={styles.notice}>{verification?.automaticReleaseActive ? 'Automatic release is active.' : 'Automated release is not active.'}</Text>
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
                <Text style={styles.primaryLabel}>{"I'm OK - Check In"}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => router.push('/legacy-review')}>
                <Text style={styles.secondaryLabel}>Review My Plan</Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => router.push('/legacy-setup')}>
                <Text style={styles.secondaryLabel}>Update My Plan</Text>
              </Pressable>
              {!deleteOpen ? (
                <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => { setDeleteOpen(true); setNotice(null); }}>
                  <Text style={styles.dangerLabel}>Delete My Plan</Text>
                </Pressable>
              ) : null}
              {deleteOpen ? (
                <View style={styles.deleteBox}>
                  <Text style={styles.body}>Delete this saved plan? Your records and instructions stay. People named on the plan lose the access it gave them. Copies they already downloaded stay with them.</Text>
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
                    <Text style={styles.dangerButtonLabel}>{deleting ? 'Deleting…' : 'Confirm delete'}</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" disabled={deleting} style={styles.secondary} onPress={() => { setDeleteOpen(false); setDeletePassword(''); }}>
                    <Text style={styles.secondaryLabel}>Cancel</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
            <Summary title="My Information" detail={`${prepared} items prepared`} action="View Items" onPress={() => router.push('/legacy-review')} />
            <Summary title={"People I've Chosen"} detail={`${recipients} recipient${recipients === 1 ? '' : 's'} selected`} action="Manage Recipients" onPress={() => router.push('/legacy-setup?step=4')} />
            <Summary title="Trusted Helpers" detail={`${helpers} of 2 required helpers`} action="Manage Helpers" onPress={() => router.push('/legacy-setup?step=5')} />
            {(setup?.completeness.remainingCount ?? 0) > 0 ? (
              <Pressable accessibilityRole="button" style={styles.card} onPress={() => router.push('/legacy-setup?step=8')}>
                <Text style={styles.cardTitle}>{setup?.completeness.remainingCount} items are not in your plan</Text>
                <Text style={styles.body}>You can review them whenever you like. Nothing is added unless you choose it.</Text>
              </Pressable>
            ) : null}
          </>
        ) : null}
        {verification?.requestId || verification?.disputeRequestId ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>A Legacy check-in needs your response</Text>
            <Text style={styles.body}>Nothing is shared from this message.</Text>
            <TextInput
              accessibilityLabel="Password to respond to the Legacy check-in"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              placeholder="Password"
              placeholderTextColor={stitchColors.onSurfaceVariant}
              style={styles.input}
            />
            {verification.requestId ? (
              <Pressable accessibilityRole="button" style={styles.primary} onPress={() => void respond('APPROVE')}>
                <Text style={styles.primaryLabel}>Confirm</Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => void respond('DISPUTE')}>
              <Text style={styles.secondaryLabel}>This does not seem right</Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
      {notice ? <ScreenNotice message={notice} onDismiss={() => setNotice(null)} /> : null}
    </View>
  );
}

function planStatus(verification: LegacyVerification | null, setup: LegacyPlanSetup | null, prepared: number) {
  const state = verification?.state;
  if (state === 'ON_HOLD') return { label: 'On Hold', detail: 'This check is paused. Nothing new has been shared.' };
  if (state === 'GRACE_PERIOD' || state === 'AWAITING_HELPER_APPROVAL' || state === 'FINAL_NOTICE') {
    return { label: 'Verification in Progress', detail: 'A check is underway. Your private information stays protected until every release check is satisfied.' };
  }
  if (state === 'RELEASED') return { label: 'Released', detail: 'Only the items you named are available to the people you chose.' };
  if (!setup?.confirmedAt && !setup?.hasExistingPlan) return { label: 'Needs Setup', detail: 'Your plan has not been saved yet.' };
  if ((verification?.eligibleHelperCount ?? 0) >= 2 && (verification?.requiredApprovals ?? 0) >= 2 && prepared > 0) {
    return { label: 'Ready for Verification', detail: 'Your helpers and settings are in place. This does not mean automatic release is active.' };
  }
  return { label: 'Prepared', detail: 'Your plan is saved. Some safeguards may still be incomplete, and nothing has been shared.' };
}

function Benefit({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={styles.benefit}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.body}>{detail}</Text>
    </View>
  );
}

function Summary({ title, detail, action, onPress }: { title: string; detail: string; action: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" style={styles.summary} onPress={onPress}>
      <View>
        <Text style={styles.cardTitle}>{title}</Text>
        <Text style={styles.body}>{detail}</Text>
      </View>
      <Text style={styles.link}>{action}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stitchColors.surface },
  content: { padding: 20, paddingBottom: 48, gap: 14 },
  card: { backgroundColor: stitchColors.surfaceContainerLowest, borderRadius: 24, padding: 20, gap: 10 },
  summary: { backgroundColor: stitchColors.surfaceContainerLowest, borderRadius: 20, padding: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  benefit: { gap: 2, paddingTop: 4 },
  kicker: { color: stitchColors.secondary, fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '600' },
  title: { color: stitchColors.onSurface, fontFamily: stitchFontFamily, fontSize: 28, lineHeight: 34, fontWeight: '700' },
  cardTitle: { color: stitchColors.onSurface, fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '600' },
  body: { color: stitchColors.onSurfaceVariant, fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 22 },
  meta: { color: stitchColors.onSurface, fontFamily: stitchFontFamily, fontSize: 15 },
  notice: { color: stitchColors.onSurface, fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '500' },
  link: { color: stitchColors.secondary, fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '600' },
  primary: { backgroundColor: stitchColors.primaryContainer, borderRadius: 16, paddingVertical: 14, alignItems: 'center', marginTop: 6 },
  primaryLabel: { color: stitchColors.onPrimary, fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '600' },
  secondary: { borderRadius: 16, paddingVertical: 12, alignItems: 'center' },
  secondaryLabel: { color: stitchColors.secondary, fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '600' },
  dangerLabel: { color: stitchColors.error, fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '600' },
  deleteBox: { gap: 8, marginTop: 4 },
  danger: { backgroundColor: stitchColors.error, borderRadius: 16, paddingVertical: 14, alignItems: 'center' },
  dangerButtonLabel: { color: '#FFFFFF', fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '600' },
  input: { borderWidth: 1, borderColor: stitchColors.outlineVariant, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 10, color: stitchColors.onSurface },
});
