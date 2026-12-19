import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';

import { FindingSheet } from '@/components/readiness/FindingSheet';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Screen } from '@/components/ui/Screen';
import { colors, serif, spacing } from '@/constants/theme';
import { authErrorMessage } from '@/lib/auth/errors';
import * as readinessApi from '@/lib/readiness/api';
import type { FindingInput, ReadinessAssessment, ReadinessFinding, ReadinessHistory } from '@/lib/readiness/api';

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

  const score = assessment?.overallScore ?? 0;
  const trend = history.map((row) => Math.round(row.overallScore)).join(' → ');

  return (
    <Screen>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
        <Text style={styles.backLabel}>Back</Text>
      </Pressable>
      <PageHeader kicker="Ready" title="Family Readiness Center" detail="Monitor preparedness, risks and continuity." />
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <Card tone="teal">
        <Text style={styles.scoreLabel}>Overall Readiness</Text>
        <Text style={styles.score}>{assessment ? `${Math.round(score)}%` : '—'}</Text>
        <Text style={styles.scoreNote}>{assessment ? 'Stored assessment' : 'Not calculated'}</Text>
        <Text style={styles.scoreNote}>{onboarding == null ? 'Onboarding not recorded' : `Onboarding ${Math.round(onboarding)}%`}</Text>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void recordOnboarding()} style={styles.calculate}>
          <Text style={styles.calculateLabel}>Save onboarding at this score</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void calculate()} style={styles.calculate}>
          <Text style={styles.calculateLabel}>{busy ? 'Calculating...' : 'Calculate'}</Text>
        </Pressable>
      </Card>
      <View style={styles.itemTop}>
        <Text style={styles.section}>Priority Findings</Text>
        <Pressable accessibilityRole="button" onPress={() => { setFormError(null); setFindingOpen(true); }}>
          <Text style={styles.calculateLabel}>Add finding</Text>
        </Pressable>
      </View>
      {findings.length === 0 ? <Text style={styles.notice}>No findings</Text> : null}
      {findings.map((item) => (
        <Card key={item.id} style={styles.item}>
          <View style={styles.itemTop}>
            <Text style={styles.itemTitle}>{item.title}</Text>
            <Text style={styles.chipText}>{item.status}</Text>
          </View>
          <Text style={styles.itemDetail}>{item.finding}</Text>
          {item.status === 'OPEN' ? (
            <Pressable accessibilityRole="button" onPress={() => void resolve(item.id)}>
              <Text style={styles.calculateLabel}>Resolve</Text>
            </Pressable>
          ) : null}
        </Card>
      ))}
      <Text style={styles.section}>Readiness Trend</Text>
      <Card>
        <Text style={styles.trend}>{trend || 'No history yet'}</Text>
      </Card>
      <FindingSheet visible={findingOpen} busy={busy} error={formError} onClose={() => setFindingOpen(false)} onSave={(input) => void addFinding(input)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
  },
  backLabel: {
    color: colors.teal,
    fontSize: 15,
    fontWeight: '700',
  },
  notice: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  scoreLabel: {
    color: '#D5E4E1',
    fontSize: 13,
    letterSpacing: 0.3,
  },
  score: {
    ...serif,
    color: colors.white,
    fontSize: 56,
    lineHeight: 62,
  },
  scoreNote: {
    color: '#E7D3B0',
    fontSize: 14,
    lineHeight: 20,
  },
  calculate: {
    alignSelf: 'flex-start',
    marginTop: 12,
    borderRadius: 999,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  calculateLabel: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: '700',
  },
  section: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
    marginTop: 12,
    marginBottom: 8,
  },
  item: {
    gap: 8,
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  itemTitle: {
    flex: 1,
    color: colors.ink,
    fontSize: 16,
    fontWeight: '600',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.muted,
  },
  itemDetail: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  trend: {
    color: colors.teal,
    fontSize: 24,
    fontWeight: '700',
  },
});
