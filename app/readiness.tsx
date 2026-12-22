import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { ReadinessRing } from '@/components/home/ReadinessRing';
import { FindingSheet } from '@/components/readiness/FindingSheet';
import { FlowHeader } from '@/components/stitch/FlowHeader';
import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { flow } from '@/constants/flow';
import { stitchFontFamily } from '@/constants/stitch';
import { authErrorMessage } from '@/lib/auth/errors';
import * as readinessApi from '@/lib/readiness/api';
import type { FindingInput, ReadinessAssessment, ReadinessFinding, ReadinessHistory } from '@/lib/readiness/api';

const AREA_SCORES: { key: 'visibilityScore' | 'familyAccessScore' | 'documentationScore' | 'continuityScore' | 'financialHygieneScore'; label: string }[] = [
  { key: 'visibilityScore', label: 'Visibility' },
  { key: 'familyAccessScore', label: 'Family access' },
  { key: 'documentationScore', label: 'Documentation' },
  { key: 'continuityScore', label: 'Continuity' },
  { key: 'financialHygieneScore', label: 'Financial hygiene' },
];

export default function ReadinessScreen() {
  const [assessment, setAssessment] = useState<ReadinessAssessment | null>(null);
  const [findings, setFindings] = useState<ReadinessFinding[]>([]);
  const [history, setHistory] = useState<ReadinessHistory[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [onboarding, setOnboarding] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [findingOpen, setFindingOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [score, rows, trend, progress] = await Promise.all([
        readinessApi.getAssessment().catch((cause: unknown) => {
          if (readinessApi.isMissingAssessment(cause)) return null;
          throw cause;
        }),
        readinessApi.listFindings(),
        readinessApi.listHistory(),
        readinessApi.getOnboarding().catch((cause: unknown) => {
          if (readinessApi.isMissingAssessment(cause)) return null;
          throw cause;
        }),
      ]);
      setAssessment(score);
      setFindings(rows);
      setHistory(trend);
      setOnboarding(progress?.completedPercentage ?? null);
      setNotice(score ? null : 'No assessment yet. Calculate one from the current family records.');
    } catch (cause) {
      if (readinessApi.isMissingAssessment(cause)) {
        setNotice('Set up your family before calculating readiness.');
      } else {
        setNotice(authErrorMessage(cause, 'Could not load readiness'));
      }
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  async function recordOnboarding() {
    setBusy(true);
    try {
      const saved = await readinessApi.saveOnboarding(Math.round(assessment?.overallScore ?? 0));
      setOnboarding(saved.completedPercentage);
      setNotice('Onboarding progress saved');
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not save onboarding'));
    } finally {
      setBusy(false);
    }
  }

  async function addFinding(input: FindingInput) {
    setBusy(true);
    setFormError(null);
    try {
      const created = await readinessApi.createFinding(input);
      setFindings((current) => [created, ...current]);
      setFindingOpen(false);
    } catch (cause) {
      setFormError(authErrorMessage(cause, 'Could not save the finding'));
    } finally {
      setBusy(false);
    }
  }

  async function resolve(id: string) {
    try {
      const updated = await readinessApi.resolveFinding(id);
      setFindings((current) => current.map((item) => (item.id === updated.id ? updated : item)));
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not resolve the finding'));
    }
  }

  async function calculate() {
    setBusy(true);
    try {
      const score = await readinessApi.calculateAssessment();
      setAssessment(score);
      setHistory(await readinessApi.listHistory());
      setNotice(null);
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not calculate readiness'));
    } finally {
      setBusy(false);
    }
  }

  const score = assessment?.overallScore ?? null;
  const areas = AREA_SCORES.map((area) => ({ ...area, score: assessment?.[area.key] ?? null }));
  const scoredAreas = areas.filter((area) => typeof area.score === 'number');
  const completeAreas = scoredAreas.filter((area) => (area.score ?? 0) >= 100).length;
  const openFindings = findings.filter((item) => item.status === 'OPEN');
  const latest = history.length > 0 ? Math.round(history[0]?.overallScore ?? 0) : null;
  const earliest = history.length > 1 ? Math.round(history[history.length - 1]?.overallScore ?? 0) : null;
  const delta = latest != null && earliest != null ? latest - earliest : null;
  const chart = history.slice(0, 8).reverse();
  const { width } = useWindowDimensions();
  const stackedActions = width < 430;

  return (
    <View style={styles.screen}>
      <FlowHeader fallback="/" />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <View style={styles.heroCopy}>
            <Text accessibilityRole="header" style={styles.title}>Family Readiness Center</Text>
            <Text style={styles.subtitle}>See how prepared your family is, find important gaps, and take simple steps to be ready for life’s unexpected moments.</Text>
          </View>
          <View style={styles.heroArt}>
            <MaterialSymbol ios="checklist" android="assignment" size={54} color={flow.teal} />
            <View style={styles.heroShield}>
              <MaterialSymbol ios="checkmark.shield.fill" android="verified_user" size={36} color={flow.warm} />
            </View>
          </View>
        </View>

        {notice ? <Text style={styles.notice}>{notice}</Text> : null}

        <View style={styles.scoreCard}>
          <ReadinessRing score={score} size={118} caption="Ready" />
          <View style={styles.scoreCopy}>
            <Text style={styles.scoreTitle}>Overall Family Readiness</Text>
            <Text style={styles.scoreDetail}>{statusCopy(score, openFindings.length)}</Text>
            {scoredAreas.length > 0 ? (
              <View style={styles.pill}>
                <Text style={styles.pillLabel}>{completeAreas} of {scoredAreas.length} areas complete</Text>
              </View>
            ) : (
              <View style={styles.pill}>
                <Text style={styles.pillLabel}>{assessment ? 'Stored assessment' : 'Not calculated'}</Text>
              </View>
            )}
            <Text style={styles.onboarding}>{onboarding == null ? 'Onboarding not recorded' : `Onboarding ${Math.round(onboarding)}%`}</Text>
          </View>
        </View>

        <View style={[styles.actions, stackedActions && styles.actionsStacked]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Recalculate Readiness" disabled={busy} onPress={() => void calculate()} style={[styles.primary, stackedActions && styles.actionFull, busy && styles.disabled]}>
            <MaterialSymbol ios="arrow.triangle.2.circlepath" android="sync" size={18} color="#FFFFFF" />
            <Text style={styles.primaryLabel}>{busy ? 'Calculating...' : 'Recalculate Readiness'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="Save as Baseline" disabled={busy} onPress={() => void recordOnboarding()} style={[styles.secondary, stackedActions && styles.actionFull, busy && styles.disabled]}>
            <MaterialSymbol ios="square.and.arrow.down" android="save" size={18} color={flow.teal} />
            <Text style={styles.secondaryLabel}>Save as Baseline</Text>
          </Pressable>
        </View>

        <View style={styles.sectionHead}>
          <Text style={styles.section}>Priority Findings</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Add Finding" onPress={() => { setFormError(null); setFindingOpen(true); }} style={styles.addFinding}>
            <Text style={styles.addFindingLabel}>Add Finding</Text>
            <MaterialSymbol ios="plus" android="add" size={16} color={flow.teal} />
          </Pressable>
        </View>
        {findings.length === 0 ? <Text style={styles.notice}>No findings</Text> : null}
        <View style={styles.findingList}>
          {findings.map((item) => (
            <View key={item.id} style={styles.finding}>
              <View style={[styles.findingIcon, iconTone(item.category)]}>
                <MaterialSymbol ios={findingIcon(item.category).ios} android={findingIcon(item.category).android} size={18} color={findingIcon(item.category).color} />
              </View>
              <View style={styles.findingCopy}>
                <View style={styles.findingTop}>
                  <Text style={styles.findingTitle}>{item.title}</Text>
                  <Text style={styles.findingStatus}>{item.status}</Text>
                </View>
                <Text style={styles.findingDetail}>{item.finding}</Text>
                {item.recommendation ? <Text style={styles.findingHint}>{item.recommendation}</Text> : null}
                {item.status === 'OPEN' ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Resolve ${item.title}`} onPress={() => void resolve(item.id)} style={styles.resolve}>
                    <Text style={styles.resolveLabel}>Resolve</Text>
                  </Pressable>
                ) : null}
              </View>
              <MaterialSymbol ios="chevron.right" android="chevron_right" size={18} color={flow.muted} />
            </View>
          ))}
        </View>

        <View style={styles.sectionHead}>
          <Text style={styles.section}>Readiness Trend</Text>
        </View>
        <View style={styles.trendCard}>
          {chart.length === 0 ? (
            <Text style={styles.notice}>No history yet</Text>
          ) : (
            <>
              <View style={styles.chart}>
                {chart.map((row, index) => (
                  <View key={`${row.overallScore}-${index}`} style={styles.barWrap}>
                    <View style={[styles.bar, { height: Math.max(8, Math.round((Math.max(0, Math.min(100, row.overallScore)) / 100) * 88)) }]} />
                  </View>
                ))}
              </View>
              <View style={styles.trendCopy}>
                <Text style={styles.trendScore}>{latest}%</Text>
                {delta != null ? (
                  <View style={[styles.delta, delta < 0 && styles.deltaDown]}>
                    <Text style={[styles.deltaLabel, delta < 0 && styles.deltaDownLabel]}>{delta > 0 ? `+${delta}%` : `${delta}%`}</Text>
                  </View>
                ) : null}
                <Text style={styles.trendHint}>{history.length === 1 ? 'From the saved history' : 'Compared with the earliest saved score'}</Text>
              </View>
            </>
          )}
        </View>
      </ScrollView>
      {findingOpen ? (
        <FindingSheet visible busy={busy} error={formError} onClose={() => setFindingOpen(false)} onSave={(input) => void addFinding(input)} />
      ) : null}
    </View>
  );
}

function statusCopy(score: number | null, openCount: number): string {
  if (score == null) return 'Calculate readiness from the current family records.';
  if (score >= 100 && openCount === 0) return 'Your family records look fully prepared.';
  if (score >= 75) return 'Good progress! A few areas need your attention to be fully prepared.';
  return 'Some areas still need attention before your family is fully prepared.';
}

function findingIcon(category: string): { ios: 'building.columns.fill' | 'checkmark.shield.fill' | 'doc.text.fill' | 'exclamationmark.triangle.fill' | 'cross.case.fill' | 'person.2.fill' | 'eye.fill' | 'folder.fill'; android: 'account_balance' | 'verified_user' | 'description' | 'warning' | 'medical_services' | 'group' | 'visibility' | 'folder'; color: string } {
  if (category === 'INSURANCE') return { ios: 'checkmark.shield.fill', android: 'verified_user', color: '#1F7A6B' };
  if (category === 'NOMINEE' || category === 'ACCESS') return { ios: 'person.2.fill', android: 'group', color: '#1D4E89' };
  if (category === 'DOCUMENTATION') return { ios: 'doc.text.fill', android: 'description', color: '#1D4E89' };
  if (category === 'EMERGENCY') return { ios: 'cross.case.fill', android: 'medical_services', color: '#C45C26' };
  if (category === 'CONTINUITY') return { ios: 'exclamationmark.triangle.fill', android: 'warning', color: '#B45309' };
  if (category === 'VISIBILITY') return { ios: 'eye.fill', android: 'visibility', color: '#0B4D47' };
  if (category === 'OTHER') return { ios: 'folder.fill', android: 'folder', color: '#0B4D47' };
  return { ios: 'building.columns.fill', android: 'account_balance', color: '#C45C26' };
}

function iconTone(category: string) {
  if (category === 'INSURANCE' || category === 'VISIBILITY') return { backgroundColor: '#E5F3F0' };
  if (category === 'NOMINEE' || category === 'ACCESS' || category === 'DOCUMENTATION') return { backgroundColor: '#EAF3FB' };
  return { backgroundColor: '#FDE8DC' };
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: flow.cream },
  content: { paddingHorizontal: 20, paddingBottom: 40, gap: 16 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroCopy: { flex: 1, minWidth: 0, gap: 8 },
  title: { fontFamily: stitchFontFamily, fontSize: 30, lineHeight: 36, fontWeight: '700', color: flow.ink },
  subtitle: { fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 22, color: flow.muted },
  heroArt: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  heroShield: { position: 'absolute', right: 0, bottom: 4 },
  notice: { fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 20, color: flow.muted },
  scoreCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: flow.card,
    borderWidth: 1,
    borderColor: flow.border,
  },
  scoreCopy: { flex: 1, minWidth: 0, gap: 8 },
  scoreTitle: { fontFamily: stitchFontFamily, fontSize: 20, lineHeight: 26, fontWeight: '700', color: flow.ink },
  scoreDetail: { fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 20, color: flow.muted },
  pill: { alignSelf: 'flex-start', backgroundColor: flow.tealSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  pillLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: flow.teal },
  onboarding: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '600', color: flow.teal },
  actions: { flexDirection: 'row', gap: 10 },
  actionsStacked: { flexDirection: 'column' },
  actionFull: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%' },
  primary: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: flow.teal,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  primaryLabel: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' },
  secondary: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: flow.teal,
    backgroundColor: flow.card,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  secondaryLabel: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', color: flow.teal, textAlign: 'center' },
  disabled: { opacity: 0.55 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 4 },
  section: { fontFamily: stitchFontFamily, fontSize: 22, lineHeight: 28, fontWeight: '700', color: flow.ink },
  addFinding: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addFindingLabel: { fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '700', color: flow.teal },
  findingList: { gap: 10 },
  finding: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: flow.card,
    borderWidth: 1,
    borderColor: flow.border,
  },
  findingIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  findingCopy: { flex: 1, minWidth: 0, gap: 4 },
  findingTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  findingTitle: { flex: 1, fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: flow.ink },
  findingStatus: { fontFamily: stitchFontFamily, fontSize: 11, fontWeight: '700', color: flow.muted },
  findingDetail: { fontFamily: stitchFontFamily, fontSize: 13, lineHeight: 18, color: flow.muted },
  findingHint: { fontFamily: stitchFontFamily, fontSize: 13, lineHeight: 18, color: flow.ink },
  resolve: { alignSelf: 'flex-start', marginTop: 4, borderRadius: 999, backgroundColor: flow.tealSoft, paddingHorizontal: 10, paddingVertical: 6 },
  resolveLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: flow.teal },
  trendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 16,
    borderRadius: 20,
    backgroundColor: flow.card,
    borderWidth: 1,
    borderColor: flow.border,
  },
  chart: { flex: 1, minWidth: 0, height: 96, flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  barWrap: { flex: 1, height: 88, justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 6, backgroundColor: flow.teal },
  trendCopy: { width: 108, gap: 6 },
  trendScore: { fontFamily: stitchFontFamily, fontSize: 28, lineHeight: 32, fontWeight: '700', color: flow.ink },
  delta: { alignSelf: 'flex-start', backgroundColor: flow.tealSoft, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 4 },
  deltaDown: { backgroundColor: flow.peach },
  deltaLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: flow.teal },
  deltaDownLabel: { color: flow.warm },
  trendHint: { fontFamily: stitchFontFamily, fontSize: 12, lineHeight: 16, color: flow.muted },
});
