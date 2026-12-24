import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FormSheet } from '@/components/ui/FormSheet';

import { ReadinessRing } from '@/components/home/ReadinessRing';
import { FindingSheet } from '@/components/readiness/FindingSheet';
import { FlowHeader } from '@/components/stitch/FlowHeader';
import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { VaultToast } from '@/components/vault/VaultToast';
import { flow } from '@/constants/flow';
import { stitchFontFamily } from '@/constants/stitch';
import { authErrorMessage } from '@/lib/auth/errors';
import * as readinessApi from '@/lib/readiness/api';
import type { FindingInput, ReadinessAssessment, ReadinessFinding } from '@/lib/readiness/api';

const AREA_SCORES: {
  key: 'visibilityScore' | 'familyAccessScore' | 'documentationScore' | 'continuityScore' | 'financialHygieneScore';
  label: string;
  todo: string;
  action: string;
  href: '/vault' | '/family' | '/legacy';
}[] = [
  { key: 'visibilityScore', label: 'Information Access', todo: 'Open each private record and confirm who can access it. You can keep it private.', action: 'Open Vault', href: '/vault' },
  { key: 'familyAccessScore', label: 'Family Access', todo: 'Open Family, tap a trusted adult, and set Full Access / Co-Admin. Children can keep limited access.', action: 'Open Family', href: '/family' },
  { key: 'documentationScore', label: 'Important Documents', todo: 'File the papers that insurance, property, and document records need.', action: 'Open Vault', href: '/vault' },
  { key: 'continuityScore', label: 'Family Continuity', todo: 'Confirm each person’s own Legacy plan, name a trusted helper, and choose recipients.', action: 'Open Legacy', href: '/legacy' },
  { key: 'financialHygieneScore', label: 'Financial Organization', todo: 'Open Vault and fill the missing detail for each record: institution or lender, insurer and nominee, property notes or file, or a vehicle file. Estimated value is optional.', action: 'Open Vault', href: '/vault' },
];

export default function ReadinessScreen() {
  const { finding: findingParam } = useLocalSearchParams<{ finding?: string }>();
  const insets = useSafeAreaInsets();
  const [assessment, setAssessment] = useState<ReadinessAssessment | null>(null);
  const [findings, setFindings] = useState<ReadinessFinding[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [findingOpen, setFindingOpen] = useState(false);
  const [selectedFinding, setSelectedFinding] = useState<ReadinessFinding | null>(null);
  const [areasOpen, setAreasOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [hasArchived, setHasArchived] = useState(false);
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(async () => {
    try {
      const [score, rows] = await Promise.all([
        readinessApi.getAssessment().catch((cause: unknown) => {
          if (readinessApi.isMissingAssessment(cause)) return null;
          throw cause;
        }),
        readinessApi.listFindings(true),
      ]);
      setAssessment(score);
      setFindings(rows.filter((item) => !item.isDeleted));
      setHasArchived(rows.some((item) => item.isDeleted));
      if (typeof findingParam === 'string' && findingParam) {
        const match = rows.find((item) => item.id === findingParam && !item.isDeleted);
        if (match) setSelectedFinding(match);
      }
      setNotice(score ? null : 'No assessment yet. Calculate one from the current family records.');
    } catch (cause) {
      if (readinessApi.isMissingAssessment(cause)) {
        setNotice('Set up your family before calculating readiness.');
      } else {
        setNotice(authErrorMessage(cause, 'Could not load readiness'));
      }
    }
  }, [findingParam]);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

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

  function showToast(message: string, onUndo?: () => void) {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast({ message, onUndo });
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }

  async function archiveFinding(item: ReadinessFinding) {
    try {
      await readinessApi.archiveFinding(item.id);
      setFindings((current) => current.filter((row) => row.id !== item.id));
      setSelectedFinding((current) => (current?.id === item.id ? null : current));
      setHasArchived(true);
      showToast(`${item.title} archived`, () => {
        void readinessApi.restoreFinding(item.id).then((restored) => {
          setFindings((current) => [restored, ...current.filter((row) => row.id !== restored.id)]);
          setToast(null);
          void load();
        }).catch((cause: unknown) => {
          setNotice(authErrorMessage(cause, 'Could not undo the archive'));
        });
      });
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not archive the finding'));
    }
  }

  async function resolve(id: string) {
    try {
      const updated = await readinessApi.resolveFinding(id);
      setFindings((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      setSelectedFinding((current) => (current?.id === updated.id ? updated : current));
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not resolve the finding'));
    }
  }

  async function calculate() {
    setBusy(true);
    try {
      const score = await readinessApi.calculateAssessment();
      setAssessment(score);
      setNotice(null);
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not calculate readiness'));
    } finally {
      setBusy(false);
    }
  }

  const complete = assessment?.assessmentComplete !== false && assessment?.overallScore != null;
  const score = complete ? assessment?.overallScore ?? null : assessment?.partialScore ?? null;
  const areas = AREA_SCORES.map((area) => {
    const dimension = assessment?.dimensions?.find((item) => item.key === area.key);
    return { ...area, score: dimension ? dimension.score : assessment?.[area.key] ?? null, status: dimension?.status ?? (assessment?.[area.key] == null ? 'not_assessed' : 'assessed'), note: dimension?.note ?? area.todo };
  });
  const scoredAreas = areas.filter((area) => area.status === 'assessed' && typeof area.score === 'number');
  const completeAreas = scoredAreas.filter((area) => (area.score ?? 0) >= 100).length;
  const openFindings = findings.filter((item) => item.status === 'OPEN');
  const gaps = visibleGaps(assessment?.criticalGaps ?? [], assessment?.financialHygieneScore ?? null);
  const unknownCoverage = (assessment?.coverage ?? []).filter((item) => item.state === 'unknown');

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
          <ReadinessRing score={score} size={118} caption={complete ? 'Ready' : 'So far'} />
          <View style={styles.scoreCopy}>
            <Text style={styles.scoreTitle}>Overall Family Readiness</Text>
            <Text style={styles.scoreDetail}>{statusCopy(score, openFindings.length, complete, assessment != null)}</Text>
            {scoredAreas.length > 0 ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`${completeAreas} of ${scoredAreas.length} areas complete`} onPress={() => setAreasOpen(true)} style={styles.pill}>
                <Text style={styles.pillLabel}>{completeAreas} of {scoredAreas.length} areas complete</Text>
              </Pressable>
            ) : (
              <View style={styles.pill}>
                <Text style={styles.pillLabel}>{assessment ? 'Stored assessment' : 'Not calculated'}</Text>
              </View>
            )}
          </View>
        </View>

        {assessment?.scope === 'summary' ? (
          <Text style={styles.detailHint}>Household details are available to the Owner and Full Access members.</Text>
        ) : (
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" accessibilityLabel="Recalculate Readiness" disabled={busy} onPress={() => void calculate()} style={[styles.primary, busy && styles.disabled]}>
              <MaterialSymbol ios="arrow.triangle.2.circlepath" android="sync" size={18} color="#FFFFFF" />
              <Text style={styles.primaryLabel}>{busy ? 'Calculating...' : 'Recalculate Readiness'}</Text>
            </Pressable>
          </View>
        )}

        {gaps.length > 0 ? (
          <View style={styles.gapCard}>
            <Text style={styles.gapTitle}>Needs attention</Text>
            {gaps.map((gap) => {
              const next = gapAction(gap);
              return (
                <Pressable key={gap} accessibilityRole="button" onPress={() => router.push(next.href)} style={styles.gapPress}>
                  <Text style={styles.gapItem}>{gap}</Text>
                  <Text style={styles.areaLink}>{next.action}</Text>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {unknownCoverage.length > 0 ? (
          <Text style={styles.notice}>Some household items are not recorded yet. An empty list does not mean you have none.</Text>
        ) : null}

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
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Open ${item.title}`}
                onPress={() => setSelectedFinding(item)}
                style={styles.findingOpen}>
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
                </View>
                <MaterialSymbol ios="chevron.right" android="chevron_right" size={18} color={flow.muted} />
              </Pressable>
              {item.status === 'OPEN' ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`Resolve ${item.title}`} onPress={() => void resolve(item.id)} style={styles.resolve}>
                  <Text style={styles.resolveLabel}>Resolve</Text>
                </Pressable>
              ) : (
                <Pressable accessibilityRole="button" accessibilityLabel={`Archive ${item.title}`} onPress={() => void archiveFinding(item)} style={styles.resolve}>
                  <Text style={styles.resolveLabel}>Archive</Text>
                </Pressable>
              )}
            </View>
          ))}
        </View>
        {hasArchived ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/finding-archive')} style={styles.restore}>
            <MaterialSymbol ios="arrow.uturn.backward" android="unarchive" size={18} color={flow.teal} />
            <Text style={styles.restoreLabel}>Restore from archive</Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {findingOpen ? (
        <FindingSheet visible busy={busy} error={formError} onClose={() => setFindingOpen(false)} onSave={(input) => void addFinding(input)} />
      ) : null}
      <FormSheet visible={areasOpen} onClose={() => setAreasOpen(false)} style={[styles.detailSheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
        <View style={styles.detailHead}>
          <Text style={styles.detailTitle}>What raises readiness to 100%</Text>
          <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={() => setAreasOpen(false)} hitSlop={8}>
            <MaterialSymbol ios="xmark" android="close" size={20} color={flow.muted} />
          </Pressable>
        </View>
        <Text style={styles.detailHint}>Each area is worth the same share of the overall score. Finish the open areas, then recalculate.</Text>
        <ScrollView style={styles.areaScroll} contentContainerStyle={styles.areaList}>
          {areas.map((area) => {
            const value = typeof area.score === 'number' ? Math.round(area.score) : null;
            const done = area.status === 'assessed' && value != null && value >= 100;
            const statusLabel = area.status === 'not_applicable' ? 'Not needed' : area.status === 'insufficient' ? 'Needs a choice' : area.status === 'not_assessed' ? 'Not checked yet' : value == null ? '—' : `${value}%`;
            return (
              <View key={area.key} style={styles.areaCard}>
                <View style={styles.areaTop}>
                  <Text style={styles.areaLabel}>{area.label}</Text>
                  <Text style={styles.areaScore}>{statusLabel}</Text>
                </View>
                <Text style={styles.detailHint}>{done ? 'This area is complete.' : area.note}</Text>
                {done || area.status === 'not_applicable' ? null : (
                  <Pressable accessibilityRole="button" onPress={() => { setAreasOpen(false); router.push(area.href); }}>
                    <Text style={styles.areaLink}>{area.action}</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </ScrollView>
      </FormSheet>
      <FormSheet visible={selectedFinding != null} onClose={() => { setSelectedFinding(null); if (findingParam) router.setParams({ finding: '' }); }} style={[styles.detailSheet, { paddingBottom: Math.max(insets.bottom, 20) }]}>
        {selectedFinding ? (
          <>
            <View style={styles.detailHead}>
              <Text style={styles.detailTitle}>{selectedFinding.title}</Text>
              <Pressable accessibilityLabel="Close" accessibilityRole="button" onPress={() => { setSelectedFinding(null); if (findingParam) router.setParams({ finding: '' }); }} hitSlop={8}>
                <MaterialSymbol ios="xmark" android="close" size={20} color={flow.muted} />
              </Pressable>
            </View>
            <Text style={styles.detailStatus}>{selectedFinding.status} · {selectedFinding.severity} · {selectedFinding.category}</Text>
            <Text style={styles.detailBody}>{selectedFinding.finding}</Text>
            {selectedFinding.recommendation ? <Text style={styles.detailHint}>{selectedFinding.recommendation}</Text> : null}
            {selectedFinding.status === 'OPEN' ? (
              <Pressable accessibilityRole="button" onPress={() => void resolve(selectedFinding.id)} style={styles.detailResolve}>
                <Text style={styles.detailResolveLabel}>Resolve</Text>
              </Pressable>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => void archiveFinding(selectedFinding)} style={styles.detailResolve}>
                <Text style={styles.detailResolveLabel}>Archive</Text>
              </Pressable>
            )}
          </>
        ) : null}
      </FormSheet>
      {toast ? <VaultToast message={toast.message} onUndo={toast.onUndo} onDismiss={() => setToast(null)} /> : null}
    </View>
  );
}

function visibleGaps(gaps: string[], financialScore: number | null): string[] {
  const next = gaps.map((gap) => {
    if (gap === 'No backup administrator is designated.') {
      return 'No backup administrator is designated. Open Family, tap a trusted adult, and set Full Access / Co-Admin.';
    }
    return gap;
  });
  if (financialScore != null && financialScore < 100 && !next.some((gap) => gap.includes('institution') || gap.includes('nominee') || gap.includes('vehicle') || gap.includes('property'))) {
    next.push('Some financial records are missing a required detail. Open Vault and check Institution, nominee, property notes or file, or a vehicle file. Estimated value is optional.');
  }
  return next;
}

function gapAction(gap: string): { href: '/vault' | '/family' | '/legacy'; action: string } {
  if (gap.includes('backup administrator') || gap.includes('Family')) return { href: '/family', action: 'Open Family' };
  if (gap.includes('Legacy')) return { href: '/legacy', action: 'Open Legacy' };
  return { href: '/vault', action: 'Open Vault' };
}

function statusCopy(score: number | null, openCount: number, complete: boolean, calculated: boolean): string {
  if (!calculated) return 'Calculate readiness from the current family records.';
  if (!complete) return 'This is not a complete household score yet. Some areas still need a choice or more information.';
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
  gapCard: { gap: 6, padding: 14, borderRadius: 16, backgroundColor: '#FDE8DC', borderWidth: 1, borderColor: flow.border },
  gapTitle: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: flow.ink },
  gapItem: { fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 20, color: flow.ink },
  gapPress: { gap: 4 },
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
  areaScroll: { maxHeight: 420 },
  areaList: { gap: 10, paddingBottom: 8 },
  areaCard: { gap: 6, padding: 12, borderRadius: 14, backgroundColor: flow.card, borderWidth: 1, borderColor: flow.border },
  areaTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  areaLabel: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: flow.ink },
  areaScore: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: flow.teal },
  areaLink: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', color: flow.teal },
  pillLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: flow.teal },
  actions: { flexDirection: 'row', gap: 10 },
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
  disabled: { opacity: 0.55 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 4 },
  section: { fontFamily: stitchFontFamily, fontSize: 22, lineHeight: 28, fontWeight: '700', color: flow.ink },
  addFinding: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addFindingLabel: { fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '700', color: flow.teal },
  findingList: { gap: 10 },
  finding: {
    gap: 8,
    padding: 14,
    borderRadius: 16,
    backgroundColor: flow.card,
    borderWidth: 1,
    borderColor: flow.border,
  },
  findingOpen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  findingIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  findingCopy: { flex: 1, minWidth: 0, gap: 4 },
  findingTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  findingTitle: { flex: 1, fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: flow.ink },
  findingStatus: { fontFamily: stitchFontFamily, fontSize: 11, fontWeight: '700', color: flow.muted },
  findingDetail: { fontFamily: stitchFontFamily, fontSize: 13, lineHeight: 18, color: flow.muted },
  findingHint: { fontFamily: stitchFontFamily, fontSize: 13, lineHeight: 18, color: flow.ink },
  resolve: { alignSelf: 'flex-start', marginLeft: 52, borderRadius: 999, backgroundColor: flow.tealSoft, paddingHorizontal: 10, paddingVertical: 6 },
  resolveLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: flow.teal },
  restore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#E5F3F0',
  },
  restoreLabel: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: flow.teal },
  detailSheet: { gap: 10, padding: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: flow.cream },
  detailHead: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  detailTitle: { flex: 1, fontFamily: stitchFontFamily, fontSize: 20, fontWeight: '700', color: flow.ink },
  detailStatus: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: flow.muted },
  detailBody: { fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 22, color: flow.ink },
  detailHint: { fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 20, color: flow.muted },
  detailResolve: { alignItems: 'center', borderRadius: 14, backgroundColor: flow.teal, paddingVertical: 14 },
  detailResolveLabel: { fontFamily: stitchFontFamily, fontWeight: '700', color: '#FFFFFF' },
});
