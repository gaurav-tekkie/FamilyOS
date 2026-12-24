import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';

import { ArchiveBulkBar, ArchiveCheck } from '@/components/archive/ArchiveBulkBar';
import { FlowHeader } from '@/components/stitch/FlowHeader';
import { ScreenNotice } from '@/components/ui/ScreenNotice';
import { flow } from '@/constants/flow';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import * as assetApi from '@/lib/assets/api';
import type { FinancialAsset } from '@/lib/assets/types';
import { authErrorMessage } from '@/lib/auth/errors';
import { showAlert } from '@/lib/ui/alert';
import * as documentApi from '@/lib/documents/api';
import type { VaultDocument } from '@/lib/documents/types';

export default function VaultArchiveScreen() {
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [assets, setAssets] = useState<FinancialAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [files, holdings] = await Promise.all([
        documentApi.listDocuments(undefined, true),
        assetApi.listAssets(undefined, true),
      ]);
      const archivedDocuments = files.filter((document) => document.isDeleted);
      const archivedAssets = holdings.filter((asset) => asset.isDeleted);
      setDocuments(archivedDocuments);
      setAssets(archivedAssets);
      const visible = new Set([...archivedDocuments.map((document) => documentKey(document.id)), ...archivedAssets.map((asset) => assetKey(asset.id))]);
      setSelected((current) => new Set([...current].filter((key) => visible.has(key))));
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not load the archive'));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  async function unarchiveDocument(document: VaultDocument) {
    setBusyId(document.id);
    setError(null);
    try {
      await documentApi.restoreDocument(document.id);
      setDocuments((current) => current.filter((item) => item.id !== document.id));
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not unarchive the document'));
    } finally {
      setBusyId(null);
    }
  }

  function confirmDeleteDocument(document: VaultDocument) {
    showAlert('Delete document', `Delete ${document.fileName} permanently? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteDocument(document) },
    ]);
  }

  async function deleteDocument(document: VaultDocument) {
    setBusyId(document.id);
    setError(null);
    try {
      await documentApi.purgeDocument(document.id);
      setDocuments((current) => current.filter((item) => item.id !== document.id));
      setSelected((current) => {
        const next = new Set(current);
        next.delete(documentKey(document.id));
        return next;
      });
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not delete the document'));
    } finally {
      setBusyId(null);
    }
  }

  async function unarchiveAsset(asset: FinancialAsset) {
    setBusyId(asset.id);
    setError(null);
    try {
      await assetApi.restoreAsset(asset.id);
      setAssets((current) => current.filter((item) => item.id !== asset.id));
      setDocuments((current) => current.filter((item) => item.assetId !== asset.id));
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not unarchive the record'));
    } finally {
      setBusyId(null);
    }
  }

  function confirmDeleteAsset(asset: FinancialAsset) {
    showAlert('Delete record', `Delete ${asset.assetName} permanently? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteAsset(asset) },
    ]);
  }

  async function deleteAsset(asset: FinancialAsset) {
    setBusyId(asset.id);
    setError(null);
    try {
      await assetApi.purgeAsset(asset.id);
      setAssets((current) => current.filter((item) => item.id !== asset.id));
      setDocuments((current) => current.filter((item) => item.assetId !== asset.id));
      setSelected((current) => {
        const next = new Set(current);
        next.delete(assetKey(asset.id));
        return next;
      });
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not delete the record'));
    } finally {
      setBusyId(null);
    }
  }

  const keys = [...documents.map((document) => documentKey(document.id)), ...assets.map((asset) => assetKey(asset.id))];
  const empty = !loading && keys.length === 0;

  function toggle(key: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAll() {
    setSelected(selected.size === keys.length ? new Set() : new Set(keys));
  }

  function confirmUnarchiveSelected() {
    const count = selected.size;
    if (count === 0) return;
    showAlert('Unarchive all', `Restore ${count} archived ${count === 1 ? 'item' : 'items'}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unarchive all', onPress: () => void unarchiveSelected() },
    ]);
  }

  async function unarchiveSelected() {
    setBusyId('bulk');
    setError(null);
    const failures: string[] = [];
    const restoredAssetIds = new Set<string>();
    for (const asset of assets.filter((asset) => selected.has(assetKey(asset.id)))) {
      try {
        await assetApi.restoreAsset(asset.id);
        restoredAssetIds.add(asset.id);
        setAssets((current) => current.filter((item) => item.id !== asset.id));
        setDocuments((current) => current.filter((item) => item.assetId !== asset.id));
        setSelected((current) => {
          const next = new Set(current);
          next.delete(assetKey(asset.id));
          for (const document of documents) {
            if (document.assetId === asset.id) next.delete(documentKey(document.id));
          }
          return next;
        });
      } catch (cause) {
        failures.push(authErrorMessage(cause, asset.assetName));
      }
    }
    for (const document of documents.filter((document) => selected.has(documentKey(document.id)))) {
      if (document.assetId && restoredAssetIds.has(document.assetId)) continue;
      try {
        await documentApi.restoreDocument(document.id);
        setDocuments((current) => current.filter((item) => item.id !== document.id));
        setSelected((current) => {
          const next = new Set(current);
          next.delete(documentKey(document.id));
          return next;
        });
      } catch (cause) {
        failures.push(authErrorMessage(cause, document.fileName));
      }
    }
    if (failures.length > 0) setError(failures[0] ?? 'Could not restore every selected item');
    setBusyId(null);
  }

  function confirmDeleteSelected() {
    const count = selected.size;
    if (count === 0) return;
    showAlert('Delete all', `Delete ${count} archived ${count === 1 ? 'item' : 'items'} permanently? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete all', style: 'destructive', onPress: () => void deleteSelected() },
    ]);
  }

  async function deleteSelected() {
    setBusyId('bulk');
    setError(null);
    const failures: string[] = [];
    for (const document of documents.filter((document) => selected.has(documentKey(document.id)))) {
      try {
        await documentApi.purgeDocument(document.id);
        setDocuments((current) => current.filter((item) => item.id !== document.id));
        setSelected((current) => {
          const next = new Set(current);
          next.delete(documentKey(document.id));
          return next;
        });
      } catch (cause) {
        failures.push(authErrorMessage(cause, document.fileName));
      }
    }
    for (const asset of assets.filter((asset) => selected.has(assetKey(asset.id)))) {
      try {
        await assetApi.purgeAsset(asset.id);
        setAssets((current) => current.filter((item) => item.id !== asset.id));
        setDocuments((current) => current.filter((item) => item.assetId !== asset.id));
        setSelected((current) => {
          const next = new Set(current);
          next.delete(assetKey(asset.id));
          return next;
        });
      } catch (cause) {
        failures.push(authErrorMessage(cause, asset.assetName));
      }
    }
    if (failures.length > 0) setError(failures[0] ?? 'Could not delete every selected item');
    setBusyId(null);
  }

  return (
    <View style={styles.screen}>
      <FlowHeader fallback="/vault" />
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.pageTitle}>Unarchive vault records</Text>
        <Text style={styles.pageDetail}>Restore archived vault records, or remove them permanently. Archived records are deleted after 15 days.</Text>
        {loading ? <ActivityIndicator color={flow.teal} /> : null}
        {empty ? <Text style={styles.empty}>Nothing is archived.</Text> : null}
        <ArchiveBulkBar
          total={keys.length}
          selectedCount={selected.size}
          disabled={busyId != null}
          onToggleAll={toggleAll}
          onUnarchiveSelected={confirmUnarchiveSelected}
          onDeleteSelected={confirmDeleteSelected}
        />
        {documents.length > 0 ? <Text style={styles.section}>Documents</Text> : null}
        {documents.map((document) => (
          <View key={document.id} style={styles.card}>
            <View style={styles.titleRow}>
              <ArchiveCheck selected={selected.has(documentKey(document.id))} label={`Select ${document.fileName}`} onPress={() => toggle(documentKey(document.id))} />
              <Text style={styles.name} numberOfLines={1}>{document.fileName}</Text>
            </View>
            <Text style={styles.role}>{document.documentType?.replace(/_/g, ' ') || 'Document'}</Text>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" disabled={busyId != null} onPress={() => void unarchiveDocument(document)}>
                <Text style={styles.link}>{busyId === document.id ? 'Working...' : 'Unarchive'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busyId != null} onPress={() => confirmDeleteDocument(document)}>
                <Text style={styles.delete}>Delete</Text>
              </Pressable>
            </View>
          </View>
        ))}
        {assets.length > 0 ? <Text style={styles.section}>Records</Text> : null}
        {assets.map((asset) => (
          <View key={asset.id} style={styles.card}>
            <View style={styles.titleRow}>
              <ArchiveCheck selected={selected.has(assetKey(asset.id))} label={`Select ${asset.assetName}`} onPress={() => toggle(assetKey(asset.id))} />
              <Text style={styles.name} numberOfLines={1}>{asset.assetName}</Text>
            </View>
            <Text style={styles.role}>{asset.assetType.replace(/_/g, ' ')}</Text>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" disabled={busyId != null} onPress={() => void unarchiveAsset(asset)}>
                <Text style={styles.link}>{busyId === asset.id ? 'Working...' : 'Unarchive'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busyId != null} onPress={() => confirmDeleteAsset(asset)}>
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
  error: { fontFamily: stitchFontFamily, fontSize: 14, color: stitchColors.error },
  empty: { fontFamily: stitchFontFamily, fontSize: 15, color: flow.muted },
  section: { fontFamily: stitchFontFamily, fontSize: 18, fontWeight: '700', color: flow.ink },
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

function documentKey(id: string): string {
  return `document:${id}`;
}

function assetKey(id: string): string {
  return `asset:${id}`;
}
