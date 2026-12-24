import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { ArchiveBulkBar, ArchiveCheck } from '@/components/archive/ArchiveBulkBar';
import { FlowHeader } from '@/components/stitch/FlowHeader';
import { ScreenNotice } from '@/components/ui/ScreenNotice';
import { flow } from '@/constants/flow';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { authErrorMessage } from '@/lib/auth/errors';
import { showAlert } from '@/lib/ui/alert';
import * as readinessApi from '@/lib/readiness/api';
import type { ReadinessFinding } from '@/lib/readiness/api';

export default function FindingArchiveScreen() {
  const [findings, setFindings] = useState<ReadinessFinding[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await readinessApi.listFindings(true);
      const archived = rows.filter((item) => item.isDeleted);
      setFindings(archived);
      const visible = new Set(archived.map((item) => item.id));
      setSelected((current) => new Set([...current].filter((id) => visible.has(id))));
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not load archived findings'));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  async function unarchive(item: ReadinessFinding) {
    setBusyId(item.id);
    setError(null);
    try {
      await readinessApi.restoreFinding(item.id);
      setFindings((current) => current.filter((row) => row.id !== item.id));
      setSelected((current) => {
        const next = new Set(current);
        next.delete(item.id);
        return next;
      });
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not unarchive the finding'));
    } finally {
      setBusyId(null);
    }
  }

  function confirmDelete(item: ReadinessFinding) {
    showAlert('Delete finding', `Delete ${item.title} permanently? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void remove(item) },
    ]);
  }

  async function remove(item: ReadinessFinding) {
    setBusyId(item.id);
    setError(null);
    try {
      await readinessApi.purgeFinding(item.id);
      setFindings((current) => current.filter((row) => row.id !== item.id));
      setSelected((current) => {
        const next = new Set(current);
        next.delete(item.id);
        return next;
      });
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not delete the finding'));
    } finally {
      setBusyId(null);
    }
  }

  function toggle(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAll() {
    setSelected(selected.size === findings.length ? new Set() : new Set(findings.map((item) => item.id)));
  }

  function confirmUnarchiveSelected() {
    const count = selected.size;
    if (count === 0) return;
    showAlert('Unarchive all', `Restore ${count} archived ${count === 1 ? 'finding' : 'findings'}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unarchive all', onPress: () => void unarchiveSelected() },
    ]);
  }

  async function unarchiveSelected() {
    setBusyId('bulk');
    setError(null);
    const failures: string[] = [];
    for (const item of findings.filter((row) => selected.has(row.id))) {
      try {
        await readinessApi.restoreFinding(item.id);
        setFindings((current) => current.filter((row) => row.id !== item.id));
        setSelected((current) => {
          const next = new Set(current);
          next.delete(item.id);
          return next;
        });
      } catch (cause) {
        failures.push(authErrorMessage(cause, 'Could not unarchive a finding'));
      }
    }
    if (failures.length > 0) setError(failures[0] ?? 'Could not restore every selected finding');
    setBusyId(null);
  }

  function confirmDeleteSelected() {
    const count = selected.size;
    if (count === 0) return;
    showAlert('Delete all', `Delete ${count} archived ${count === 1 ? 'finding' : 'findings'} permanently? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete all', style: 'destructive', onPress: () => void deleteSelected() },
    ]);
  }

  async function deleteSelected() {
    setBusyId('bulk');
    setError(null);
    const failures: string[] = [];
    for (const item of findings.filter((row) => selected.has(row.id))) {
      try {
        await readinessApi.purgeFinding(item.id);
        setFindings((current) => current.filter((row) => row.id !== item.id));
        setSelected((current) => {
          const next = new Set(current);
          next.delete(item.id);
          return next;
        });
      } catch (cause) {
        failures.push(authErrorMessage(cause, 'Could not delete a finding'));
      }
    }
    if (failures.length > 0) setError(failures[0] ?? 'Could not delete every selected finding');
    setBusyId(null);
  }

  const empty = !loading && findings.length === 0;

  return (
    <View style={styles.screen}>
      <FlowHeader fallback="/readiness" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.pageTitle}>Unarchive findings</Text>
        <Text style={styles.pageDetail}>Restore archived findings, or remove them permanently. Archived findings are deleted after 15 days.</Text>
        {loading ? <ActivityIndicator color={flow.teal} /> : null}
        {empty ? <Text style={styles.empty}>Nothing is archived.</Text> : null}
        <ArchiveBulkBar
          total={findings.length}
          selectedCount={selected.size}
          disabled={busyId != null}
          onToggleAll={toggleAll}
          onUnarchiveSelected={confirmUnarchiveSelected}
          onDeleteSelected={confirmDeleteSelected}
        />
        {findings.map((item) => (
          <View key={item.id} style={styles.card}>
            <View style={styles.titleRow}>
              <ArchiveCheck selected={selected.has(item.id)} label={`Select ${item.title}`} onPress={() => toggle(item.id)} />
              <Text style={styles.name} numberOfLines={1}>{item.title}</Text>
            </View>
            <Text style={styles.role}>{item.finding}</Text>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" disabled={busyId != null} onPress={() => void unarchive(item)}>
                <Text style={styles.link}>{busyId === item.id ? 'Working...' : 'Unarchive'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busyId != null} onPress={() => confirmDelete(item)}>
                <Text style={styles.delete}>Delete</Text>
              </Pressable>
            </View>
          </View>
        ))}
      </ScrollView>
      {error ? <ScreenNotice message={error} onDismiss={() => setError(null)} safe /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: flow.cream },
  pageTitle: { fontFamily: stitchFontFamily, fontSize: 30, lineHeight: 36, fontWeight: '700', color: flow.ink },
  pageDetail: { fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 22, color: flow.muted },
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 12 },
  empty: { fontFamily: stitchFontFamily, fontSize: 15, color: flow.muted },
  card: {
    gap: 6,
    padding: 16,
    borderRadius: 16,
    backgroundColor: flow.card,
    borderWidth: 1,
    borderColor: flow.border,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: flow.ink },
  role: { fontFamily: stitchFontFamily, fontSize: 13, color: flow.muted },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 },
  link: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', color: flow.teal },
  delete: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', color: stitchColors.error },
});
