import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { FlowHeader } from '@/components/stitch/FlowHeader';
import { flow } from '@/constants/flow';
import { stitchFontFamily } from '@/constants/stitch';
import { authErrorMessage } from '@/lib/auth/errors';
import * as simulationApi from '@/lib/legacy/simulation';
import type { SimulationDashboard, SimulationStatus } from '@/lib/legacy/simulation';

export default function LegacySimulationScreen() {
  const [status, setStatus] = useState<SimulationStatus | null>(null);
  const [dashboard, setDashboard] = useState<SimulationDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const next = await simulationApi.simulationStatus();
      setStatus(next);
      if (next.enabled && next.authorized) {
        setDashboard(await simulationApi.simulationDashboard());
      } else {
        setDashboard(null);
      }
      setError(null);
    } catch (caught) {
      setStatus({ enabled: false, authorized: false, reason: 'unavailable' });
      setDashboard(null);
      setError(authErrorMessage(caught, 'Legacy Simulation is unavailable.'));
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
    } catch (caught) {
      setError(authErrorMessage(caught, 'That simulation step could not be completed.'));
    } finally {
      setBusy(false);
    }
  }

  if (!__DEV__ || (status && !status.enabled)) {
    return (
      <View style={styles.screen}>
        <FlowHeader fallback="/" />
        <Text style={styles.blocked}>Legacy Simulation is available only in a development test environment.</Text>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <FlowHeader fallback="/" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.banner}>
          <Text style={styles.kicker}>Developer Tools</Text>
          <Text style={styles.title}>Legacy Simulation</Text>
          <Text style={styles.warning}>Test data only. No real information will be released.</Text>
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {!status?.authorized ? (
          <View style={styles.card}>
            <Text style={styles.section}>Test Household</Text>
            <Text style={styles.body}>{status?.scenarioReady ? 'Sign in as Legacy Test Owner to continue this scenario.' : 'Create the synthetic household, then sign in as Legacy Test Owner.'}</Text>
            <Text style={styles.body}>Accounts use example.test addresses. Password: LegacySim1</Text>
            <Pressable accessibilityRole="button" disabled={busy} style={styles.primary} onPress={() => void run(() => simulationApi.createSimulationScenario())}>
              <Text style={styles.primaryLabel}>Create test scenario</Text>
            </Pressable>
          </View>
        ) : null}
        {dashboard ? (
          <>
            <View style={styles.card}>
              <Text style={styles.section}>Test Household</Text>
              <Text style={styles.body}>{dashboard.familyName}</Text>
              {dashboard.members.map((member) => (
                <Text key={member.email ?? member.fullName} style={styles.body}>{member.fullName}</Text>
              ))}
              <Pressable accessibilityRole="button" disabled={busy} style={styles.secondary} onPress={() => void run(() => simulationApi.createSimulationScenario())}>
                <Text style={styles.secondaryLabel}>Reset this test scenario</Text>
              </Pressable>
            </View>
            <View style={styles.card}>
              <Text style={styles.section}>Plan Setup</Text>
              <Text style={styles.body}>Plan status: {dashboard.planStatus ?? 'Not started'}</Text>
              <Text style={styles.body}>{dashboard.nextAction}</Text>
              <Pressable accessibilityRole="button" style={styles.primary} onPress={() => router.push('/legacy-setup')}>
                <Text style={styles.primaryLabel}>Open Legacy setup</Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => router.push('/(tabs)/legacy')}>
                <Text style={styles.secondaryLabel}>Open Legacy</Text>
              </Pressable>
            </View>
            <View style={styles.card}>
              <Text style={styles.section}>Verification Progress</Text>
              <Text style={styles.body}>Stage: {dashboard.caseState ?? 'Waiting'}</Text>
              {dashboard.holdReason ? <Text style={styles.body}>{dashboard.holdReason}</Text> : null}
              <Text style={styles.body}>Simulated time: {dashboard.virtualNow ?? 'Not set'}</Text>
              {!dashboard.caseState && dashboard.planStatus === 'ACTIVE' ? (
                <Action label="Simulate missed check-in" disabled={busy} onPress={() => void run(() => simulationApi.advanceSimulationClock('MISSED_CHECK_IN'))} />
              ) : null}
              {dashboard.caseState === 'GRACE_PERIOD' ? (
                <>
                  <Action label="Record simulated owner notice" disabled={busy} onPress={() => void run(() => simulationApi.simulateOwnerNotice('GRACE_OWNER', 'SIMULATED_DELIVERED'))} />
                  <Action label="Leave owner contact unconfirmed" disabled={busy} onPress={() => void run(() => simulationApi.simulateOwnerNotice('GRACE_OWNER', 'UNCONFIRMED'))} />
                  <Action label="Advance past grace period" disabled={busy} onPress={() => void run(() => simulationApi.advanceSimulationClock('AFTER_GRACE'))} />
                </>
              ) : null}
              {dashboard.caseState === 'AWAITING_HELPER_APPROVAL' ? (
                <Action label="Evaluate current stage" disabled={busy} onPress={() => void run(() => simulationApi.evaluateCurrentStage())} />
              ) : null}
              {dashboard.caseState === 'FINAL_NOTICE' ? (
                <>
                  <Action label="Record simulated final owner notice" disabled={busy} onPress={() => void run(() => simulationApi.simulateOwnerNotice('FINAL_OWNER', 'SIMULATED_DELIVERED'))} />
                  <Action label="Leave final owner contact unconfirmed" disabled={busy} onPress={() => void run(() => simulationApi.simulateOwnerNotice('FINAL_OWNER', 'UNCONFIRMED'))} />
                  <Action label="Advance past final notice" disabled={busy} onPress={() => void run(() => simulationApi.advanceSimulationClock('AFTER_FINAL'))} />
                </>
              ) : null}
              {dashboard.caseState === 'ON_HOLD' ? (
                <Text style={styles.body}>This verification is on hold. Progression actions stay unavailable until the hold is resolved.</Text>
              ) : null}
              {(dashboard.disputeCorrections ?? []).map((correction, index) => (
                <Text key={`${correction.status}-${index}`} style={styles.body}>Dispute correction: {correction.status}. The original case stays paused.</Text>
              ))}
              {dashboard.caseState === 'RELEASED' ? (
                <Text style={styles.body}>Release result: authorized synthetic grants were issued by the Legacy workflow. Active grants: {dashboard.grantCount}.</Text>
              ) : null}
            </View>
            {dashboard.caseState === 'AWAITING_HELPER_APPROVAL' || dashboard.helpers.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.section}>Helper Responses</Text>
                <Text style={styles.body}>Each helper must sign in separately and use the normal Legacy screen.</Text>
                {dashboard.helpers.map((helper, index) => (
                  <Text key={`${helper.status}-${index}`} style={styles.body}>Helper request: {helper.status}</Text>
                ))}
                {dashboard.caseState === 'AWAITING_HELPER_APPROVAL' && dashboard.helpers.some((helper) => helper.status === 'PENDING') ? (
                  <Action label="Expire helper requests" disabled={busy} onPress={() => void run(() => simulationApi.advanceSimulationClock('EXPIRE_HELPERS'))} />
                ) : null}
              </View>
            ) : null}
            <View style={styles.card}>
              <Text style={styles.section}>Recipient Access</Text>
              <Text style={styles.body}>Active grants: {dashboard.grantCount}</Text>
              <Text style={styles.body}>{dashboard.caseState === 'RELEASED' ? 'Sign in as Legacy Test Recipient and open Vault to confirm the authorized items.' : 'Sign in as Legacy Test Recipient and open Vault. Grants are issued only by the Legacy workflow.'}</Text>
              <Pressable accessibilityRole="button" style={styles.secondary} onPress={() => router.push('/(tabs)/vault')}>
                <Text style={styles.secondaryLabel}>Open Vault</Text>
              </Pressable>
            </View>
            <View style={styles.card}>
              <Text style={styles.section}>Audit Results</Text>
              {dashboard.events.map((event) => (
                <Text key={`${event.createdAt}-${event.eventType}`} style={styles.body}>{event.message}</Text>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

function Action({ label, onPress, disabled }: { label: string; onPress: () => void; disabled: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} style={styles.secondary} onPress={onPress}>
      <Text style={styles.secondaryLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: flow.cream },
  content: { padding: 20, gap: 14, paddingBottom: 40 },
  banner: { backgroundColor: '#FFF6E4', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#E7C98A', gap: 6 },
  kicker: { color: flow.amber, fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700' },
  title: { color: flow.ink, fontFamily: stitchFontFamily, fontSize: 24, fontWeight: '700' },
  warning: { color: flow.ink, fontFamily: stitchFontFamily, fontSize: 15 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, gap: 8, borderWidth: 1, borderColor: flow.border },
  section: { color: flow.teal, fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700' },
  body: { color: flow.muted, fontFamily: stitchFontFamily, fontSize: 14 },
  error: { color: '#BA1A1A', fontFamily: stitchFontFamily, fontSize: 14 },
  blocked: { color: flow.muted, fontFamily: stitchFontFamily, fontSize: 15, padding: 20 },
  primary: { backgroundColor: flow.teal, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  primaryLabel: { color: '#FFFFFF', fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700' },
  secondary: { backgroundColor: flow.tealSoft, borderRadius: 14, paddingVertical: 12, alignItems: 'center' },
  secondaryLabel: { color: flow.teal, fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700' },
});
