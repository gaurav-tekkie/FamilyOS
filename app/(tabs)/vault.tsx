import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFonts } from 'expo-font';
import { router, useFocusEffect } from 'expo-router';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { StitchHeader } from '@/components/stitch/StitchHeader';
import { AssetClassChips } from '@/components/vault/AssetClassChips';
import { AssetSheet, type AssetDraft } from '@/components/vault/AssetSheet';
import { DocumentSheet, type DocumentDraft } from '@/components/vault/DocumentSheet';
import { NomineeSheet } from '@/components/vault/NomineeSheet';
import { RecentActivity, type VaultEntry } from '@/components/vault/RecentActivity';
import { VaultCategories } from '@/components/vault/VaultCategories';
import { VaultQuickAdd } from '@/components/vault/VaultQuickAdd';
import { VaultSummary, type ReadinessFilter } from '@/components/vault/VaultSummary';
import { VaultToast } from '@/components/vault/VaultToast';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import * as dashboardApi from '@/lib/dashboard/api';
import type { VaultMetric, VaultSummaryCounts } from '@/lib/dashboard/types';
import * as assetApi from '@/lib/assets/api';
import type { AssetNominee } from '@/lib/assets/api';
import { assetDetail, assetIcon, assetMeta, assetNeedsAttention } from '@/lib/assets/present';
import type { AssetType, FinancialAsset } from '@/lib/assets/types';
import { authErrorMessage } from '@/lib/auth/errors';
import { showAlert } from '@/lib/ui/alert';
import { useTabScroll } from '@/lib/navigation/tab-scroll';
import * as documentApi from '@/lib/documents/api';
import * as emergencyApi from '@/lib/emergency/api';
import { documentDetail, documentIcon, documentMeta, hasFile, needsAttention } from '@/lib/documents/present';
import type { DocumentCategory, VaultDocument } from '@/lib/documents/types';
import { confirmDuplicateSave, duplicateAsset, duplicateDocument } from '@/lib/vault/duplicate';
import { VAULT_GROUPS, documentTypeForAsset, vaultGroup } from '@/lib/vault/groups';
import { assetKindLabel, documentKindLabel, optionalDate } from '@/lib/vault/quick-add';

type Chip = 'all' | 'assets' | 'liabilities' | 'financial' | 'mortgages' | 'legal' | 'keys';

const CHIP_BOXES: Partial<Record<Chip, string[]>> = {
  assets: ['bank', 'insurance', 'property', 'vehicles', 'keys', 'other'],
  liabilities: ['property'],
  financial: ['bank', 'insurance', 'other'],
  mortgages: ['property'],
  legal: ['legal'],
  keys: ['keys'],
};

type ToastState = {
  message: string;
  onUndo?: () => void;
};

type PendingArchive = {
  id: string;
  kind: VaultEntry['kind'];
  document?: VaultDocument;
  asset?: FinancialAsset;
  attachedDocuments: VaultDocument[];
  cancelled: boolean;
  committed: boolean;
  reverted: boolean;
};

export default function VaultScreen() {
  useFonts({
    PlusJakartaSans: require('@/assets/fonts/PlusJakartaSans.ttf'),
  });

  const { ref: scrollRef, onScroll } = useTabScroll('vault');
  const activityOffset = useRef(0);
  const categoriesOffset = useRef(0);
  const pendingArchive = useRef<PendingArchive | null>(null);
  const archiveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressedIds = useRef(new Set<string>());
  const revivingIds = useRef(new Set<string>());
  const mounted = useRef(true);
  const [chip, setChip] = useState<Chip>('all');
  const [category, setCategory] = useState<string | null>(null);
  const [filter, setFilter] = useState<ReadinessFilter | null>(null);
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [assets, setAssets] = useState<FinancialAsset[]>([]);
  const [hasArchived, setHasArchived] = useState(false);
  const [missing, setMissing] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetType, setSheetType] = useState<DocumentCategory>('OTHER');
  const [editing, setEditing] = useState<VaultDocument | null>(null);
  const [assetOpen, setAssetOpen] = useState(false);
  const [assetType, setAssetType] = useState<AssetType>('BANK_ACCOUNT');
  const [editingAsset, setEditingAsset] = useState<FinancialAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [nomineeAsset, setNomineeAsset] = useState<FinancialAsset | null>(null);
  const [nominees, setNominees] = useState<AssetNominee[]>([]);
  const [metrics, setMetrics] = useState<VaultMetric[]>([]);
  const [summary, setSummary] = useState<VaultSummaryCounts | null>(null);
  const [retrieval, setRetrieval] = useState('No emergency contact saved for retrieval');

  const load = useCallback(async () => {
    try {
      const [rows, holdings, tiles, contacts, counts] = await Promise.all([
        documentApi.listDocuments(undefined, true),
        assetApi.listAssets(undefined, true),
        dashboardApi.vaultMetrics(),
        emergencyApi.listContacts(),
        dashboardApi.vaultSummary(),
      ]);
      const activeDocuments = rows.filter((document) => !document.isDeleted);
      const activeAssets = holdings.filter((asset) => !asset.isDeleted);
      for (const id of suppressedIds.current) {
        if (!activeDocuments.some((document) => document.id === id) && !activeAssets.some((asset) => asset.id === id)) {
          suppressedIds.current.delete(id);
        }
      }
      for (const id of revivingIds.current) {
        if (activeDocuments.some((document) => document.id === id) || activeAssets.some((asset) => asset.id === id)) {
          revivingIds.current.delete(id);
        }
      }
      setDocuments((current) => [
        ...current.filter((document) => revivingIds.current.has(document.id) && !activeDocuments.some((item) => item.id === document.id)),
        ...activeDocuments.filter((document) => !suppressedIds.current.has(document.id)),
      ]);
      setAssets((current) => [
        ...current.filter((asset) => revivingIds.current.has(asset.id) && !activeAssets.some((item) => item.id === asset.id)),
        ...activeAssets.filter((asset) => !suppressedIds.current.has(asset.id)),
      ]);
      setHasArchived(rows.some((document) => document.isDeleted) || holdings.some((asset) => asset.isDeleted));
      setMetrics(tiles);
      setSummary(counts);
      setRetrieval(retrievalLabel(contacts.map((contact) => contact.contactName).filter((name): name is string => Boolean(name))));
      setMissing(false);
    } catch (cause) {
      if (documentApi.isMissingFamily(cause) || assetApi.isMissingFamily(cause) || emergencyApi.isMissingFamily(cause)) {
        setDocuments([]);
        setAssets([]);
        setHasArchived(false);
        setMetrics([]);
        setSummary(null);
        setRetrieval('No emergency contact saved for retrieval');
        setMissing(true);
      } else {
        setToast({ message: authErrorMessage(cause, 'Could not load the vault') });
      }
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  useEffect(() => () => {
    mounted.current = false;
    if (archiveTimer.current) clearTimeout(archiveTimer.current);
  }, []);

  useEffect(() => {
    if (!toast || toast.onUndo) return;
    const timeout = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timeout);
  }, [toast]);

  const visibleDocuments = useMemo(() => {
    const boxes = category ? [category] : CHIP_BOXES[chip];
    return documents.filter((document) => {
      if (boxes && !boxes.some((id) => vaultGroup(id)?.documents.includes(document.documentType ?? 'OTHER'))) return false;
      if (filter === 'documented') return hasFile(document) && !needsAttention(document);
      if (filter === 'attention') return needsAttention(document);
      return true;
    });
  }, [category, chip, documents, filter]);

  const visibleAssets = useMemo(() => {
    const boxes = category ? [category] : CHIP_BOXES[chip];
    return assets.filter((asset) => {
      if (boxes && !boxes.some((id) => vaultGroup(id)?.assets.includes(asset.assetType))) return false;
      if (filter === 'documented') return !assetNeedsAttention(asset);
      if (filter === 'attention') return assetNeedsAttention(asset);
      return true;
    });
  }, [assets, category, chip, filter]);

  const classCounts = useMemo(() => {
    const boxCount = (ids: string[]) => {
      if (metrics.length > 0) return metrics.filter((metric) => ids.includes(metric.id)).reduce((sum, metric) => sum + metric.count, 0);
      return ids.reduce((sum, id) => {
        const group = vaultGroup(id);
        if (!group) return sum;
        const groupAssets = assets.filter((asset) => group.assets.includes(asset.assetType));
        const assetIds = new Set(groupAssets.map((asset) => asset.id));
        return sum
          + groupAssets.length
          + documents.filter((document) => group.documents.includes(document.documentType ?? 'OTHER') && (!document.assetId || !assetIds.has(document.assetId))).length;
      }, 0);
    };
    const counted = (id: Chip) => boxCount(CHIP_BOXES[id] ?? []);
    return {
      all: metrics.length > 0 ? metrics.reduce((sum, metric) => sum + metric.count, 0) : documents.length + assets.length,
      assets: counted('assets'),
      liabilities: counted('liabilities'),
      financial: counted('financial'),
      mortgages: counted('mortgages'),
      legal: counted('legal'),
      keys: counted('keys'),
    };
  }, [assets, documents, metrics]);

  const records = [...documents, ...assets];
  const localAttention = documents.filter((document) => needsAttention(document)).length
    + assets.filter((asset) => assetNeedsAttention(asset)).length;
  const recordTotal = summary?.totalRecords
    ?? (metrics.length > 0 ? metrics.reduce((sum, metric) => sum + metric.count, 0) : records.length);
  const attentionCount = metrics.length > 0
    ? metrics.reduce((sum, metric) => sum + metric.attentionCount, 0)
    : localAttention;
  const documentedCount = Math.max(recordTotal - attentionCount, 0);
  const activity = [...visibleDocuments.map((document) => ({
    at: Date.parse(document.uploadedAt ?? document.createdAt ?? '') || 0,
    entry: toEntry(document),
  })), ...visibleAssets.map((asset) => ({
    at: Date.parse(asset.updatedAt ?? asset.createdAt ?? '') || 0,
    entry: toAssetEntry(asset),
  }))].sort((left, right) => right.at - left.at);
  const entries = activity.slice(0, 5).map((item) => item.entry);

  async function refreshMetrics() {
    try {
      const [tiles, counts] = await Promise.all([dashboardApi.vaultMetrics(), dashboardApi.vaultSummary()]);
      setMetrics(tiles);
      setSummary(counts);
    } catch (cause) {
      if (!(cause instanceof Error)) return;
    }
  }

  function selectFilter(next: ReadinessFilter) {
    if (next === 'attention') {
      if (attentionCount === 0) return;
      const flagged = metrics.filter((metric) => metric.attentionCount > 0);
      if (flagged.length === 1) {
        showCategory(flagged[0].id);
        return;
      }
      scrollRef.current?.scrollTo({ y: categoriesOffset.current, animated: true });
      return;
    }
    setFilter(next);
    scrollRef.current?.scrollTo({ y: activityOffset.current, animated: true });
  }

  function showCategory(id: string) {
    router.push({ pathname: '/vault-category', params: { id } });
  }

  function showFullVault() {
    router.push({ pathname: '/vault-category', params: { id: 'all' } });
  }

  async function saveDocument(draft: DocumentDraft) {
    if (duplicateDocument(documents, draft, editing?.id)) {
      const proceed = await confirmDuplicateSave(draft.fileName, documentKindLabel(draft.documentType));
      if (!proceed) return;
    }
    setBusy(true);
    setFormError(null);
    try {
      if (editing) {
        const expiryDate = optionalDate(draft.expiryDate);
        if (expiryDate === 'invalid') {
          setFormError('Enter the expiry date as YYYY-MM-DD');
          return;
        }
        let saved = await documentApi.updateDocument(editing.id, {
          fileName: draft.fileName,
          documentType: draft.documentType,
          isSharedWithFamily: draft.isSharedWithFamily,
          expiryDate,
        });
        if (draft.file) saved = await documentApi.uploadDocument(editing.id, draft.file);
        setDocuments((current) => current.map((item) => (item.id === saved.id ? saved : item)));
        setSheetOpen(false);
        setEditing(null);
        setToast({ message: `${saved.fileName} updated` });
        void refreshMetrics();
        return;
      }
      const expiryDate = optionalDate(draft.expiryDate);
      if (expiryDate === 'invalid') {
        setFormError('Enter the expiry date as YYYY-MM-DD');
        return;
      }
      const created = await documentApi.createDocument({
        fileName: draft.fileName,
        documentType: draft.documentType,
        isSharedWithFamily: draft.isSharedWithFamily,
        expiryDate,
      });
      let saved = created;
      if (draft.file) {
        try {
          saved = await documentApi.uploadDocument(created.id, draft.file);
        } catch (cause) {
          await documentApi.deleteDocument(created.id).catch(() => undefined);
          throw cause;
        }
      }
      setDocuments((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      setSheetOpen(false);
      setToast({ message: draft.file ? `${saved.fileName} filed` : `${saved.fileName} saved. Add a file when you are ready.` });
      void refreshMetrics();
    } catch (cause) {
      setFormError(authErrorMessage(cause, 'Could not save the document'));
    } finally {
      setBusy(false);
    }
  }

  async function saveAsset(draft: AssetDraft) {
    if (duplicateAsset(assets, draft, editingAsset?.id)) {
      const proceed = await confirmDuplicateSave(draft.assetName, assetKindLabel(draft.assetType));
      if (!proceed) return;
    }
    setBusy(true);
    setFormError(null);
    const renewalDate = optionalDate(draft.renewalDate);
    const maturityDate = optionalDate(draft.maturityDate);
    if (renewalDate === 'invalid' || maturityDate === 'invalid') {
      setFormError('Enter dates as YYYY-MM-DD');
      return;
    }
    const input = {
      assetName: draft.assetName,
      assetType: draft.assetType,
      institutionName: draft.institutionName || null,
      estimatedValue: draft.estimatedValue ? Number(draft.estimatedValue) : null,
      familyAccessible: draft.familyAccessible,
      renewalDate,
      maturityDate,
      policyNumber: draft.assetType === 'INSURANCE' ? draft.policyNumber || null : undefined,
      helpline: draft.assetType === 'INSURANCE' ? draft.helpline || null : undefined,
    };
    try {
      if (editingAsset) {
        let saved = await assetApi.updateAsset(editingAsset.id, input);
        saved = await fileAssetDocument(saved, draft);
        await saveDraftNominee(saved.id, draft);
        setAssets((current) => current.map((item) => (item.id === saved.id ? saved : item)));
        await refreshMetrics();
        setAssetOpen(false);
        setEditingAsset(null);
        setToast({ message: draft.file ? `${saved.assetName} updated with a document` : `${saved.assetName} updated` });
        return;
      }
      const created = await assetApi.createAsset({
        assetName: draft.assetName,
        assetType: draft.assetType,
        institutionName: draft.institutionName || null,
        estimatedValue: draft.estimatedValue ? Number(draft.estimatedValue) : null,
        familyAccessible: draft.familyAccessible,
        renewalDate,
        maturityDate,
        policyNumber: draft.assetType === 'INSURANCE' ? draft.policyNumber || null : undefined,
        helpline: draft.assetType === 'INSURANCE' ? draft.helpline || null : undefined,
      });
      let saved = created;
      try {
        saved = await fileAssetDocument(created, draft);
      } catch (cause) {
        await assetApi.deleteAsset(created.id).catch(() => undefined);
        throw cause;
      }
      await saveDraftNominee(saved.id, draft);
      setAssets((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      await refreshMetrics();
      setAssetOpen(false);
      setEditingAsset(null);
      setToast({ message: draft.file ? `${saved.assetName} recorded with a document` : `${saved.assetName} recorded` });
    } catch (cause) {
      setFormError(authErrorMessage(cause, 'Could not save the asset'));
    } finally {
      setBusy(false);
    }
  }

  async function fileAssetDocument(asset: FinancialAsset, draft: AssetDraft): Promise<FinancialAsset> {
    if (!draft.file) return asset;
    const filed = await documentApi.filePickedDocument(draft.file, documentTypeForAsset(asset.assetType), draft.familyAccessible, {
      id: asset.id,
      name: asset.assetName,
    });
    setDocuments((current) => [filed, ...current.filter((item) => item.id !== filed.id)]);
    return assetApi.updateAsset(asset.id, { documentAvailable: true });
  }

  function editRecord(entry: VaultEntry) {
    if (entry.kind === 'asset') {
      const asset = assets.find((item) => item.id === entry.id);
      if (!asset) return;
      setEditing(null);
      setEditingAsset(asset);
      setAssetType(asset.assetType);
      setFormError(null);
      setAssetOpen(true);
      return;
    }
    editDocument(entry);
  }

  function editDocument(entry: VaultEntry) {
    const document = documents.find((item) => item.id === entry.id);
    if (!document) return;
    setEditing(document);
    setSheetType(document.documentType ?? 'OTHER');
    setFormError(null);
    setSheetOpen(true);
  }

  function restorePending(pending: PendingArchive) {
    if (pending.document) {
      const document = pending.document;
      setDocuments((current) => current.some((item) => item.id === document.id) ? current : [document, ...current]);
    }
    if (pending.attachedDocuments.length > 0) {
      setDocuments((current) => {
        const ids = new Set(current.map((item) => item.id));
        return [...pending.attachedDocuments.filter((item) => !ids.has(item.id)), ...current];
      });
    }
    if (pending.asset) {
      const asset = pending.asset;
      setAssets((current) => current.some((item) => item.id === asset.id) ? current : [asset, ...current]);
    }
  }

  function hidePending(pending: PendingArchive) {
    if (pending.document) setDocuments((current) => current.filter((document) => document.id !== pending.id));
    const attached = new Set(pending.attachedDocuments.map((document) => document.id));
    if (attached.size > 0) setDocuments((current) => current.filter((document) => !attached.has(document.id)));
    if (pending.asset) setAssets((current) => current.filter((asset) => asset.id !== pending.id));
  }

  async function undoArchive(pending: PendingArchive) {
    if (pending.reverted) return;
    pending.reverted = true;
    const request = pending.kind === 'asset' ? assetApi.restoreAsset(pending.id) : documentApi.restoreDocument(pending.id);
    try {
      await request;
      revivingIds.current.delete(pending.id);
    } catch (cause) {
      revivingIds.current.delete(pending.id);
      for (const document of pending.attachedDocuments) revivingIds.current.delete(document.id);
      suppressedIds.current.add(pending.id);
      for (const document of pending.attachedDocuments) suppressedIds.current.add(document.id);
      if (mounted.current) hidePending(pending);
      const message = authErrorMessage(cause, 'Could not undo the archive');
      if (mounted.current) setToast({ message });
      showAlert('Could not undo', message);
    }
  }

  function archive(entry: VaultEntry) {
    if (pendingArchive.current && pendingArchive.current.id !== entry.id) {
      pendingArchive.current = null;
      if (archiveTimer.current) clearTimeout(archiveTimer.current);
      archiveTimer.current = null;
    }
    const attachedDocuments = entry.kind === 'asset' ? documents.filter((document) => document.assetId === entry.id) : [];
    const pending: PendingArchive = {
      id: entry.id,
      kind: entry.kind,
      document: entry.kind === 'document' ? documents.find((document) => document.id === entry.id) : undefined,
      asset: entry.kind === 'asset' ? assets.find((asset) => asset.id === entry.id) : undefined,
      attachedDocuments,
      cancelled: false,
      committed: false,
      reverted: false,
    };
    pendingArchive.current = pending;
    suppressedIds.current.add(entry.id);
    for (const document of attachedDocuments) suppressedIds.current.add(document.id);
    hidePending(pending);
    if (archiveTimer.current) clearTimeout(archiveTimer.current);
    const undo = () => {
      if (pending.cancelled || pendingArchive.current?.id !== entry.id) return;
      pending.cancelled = true;
      pendingArchive.current = null;
      if (archiveTimer.current) clearTimeout(archiveTimer.current);
      archiveTimer.current = null;
      suppressedIds.current.delete(entry.id);
      for (const document of pending.attachedDocuments) suppressedIds.current.delete(document.id);
      if (pending.committed) {
        revivingIds.current.add(entry.id);
        for (const document of pending.attachedDocuments) revivingIds.current.add(document.id);
      }
      restorePending(pending);
      setToast(null);
      if (pending.committed) void undoArchive(pending);
    };
    setToast({ message: `${entry.title} archived`, onUndo: undo });
    archiveTimer.current = setTimeout(() => {
      if (pendingArchive.current?.id === entry.id) pendingArchive.current = null;
      setToast((current) => (current?.onUndo === undo ? null : current));
    }, 5000);
    void (async () => {
      try {
        if (pending.kind === 'asset') await assetApi.deleteAsset(pending.id);
        else await documentApi.deleteDocument(pending.id);
        pending.committed = true;
        if (pending.cancelled) {
          revivingIds.current.add(entry.id);
          await undoArchive(pending);
          return;
        }
        if (!mounted.current) return;
        setHasArchived(true);
        await refreshMetrics();
      } catch (cause) {
        if (pending.cancelled) return;
        pending.cancelled = true;
        suppressedIds.current.delete(entry.id);
        for (const document of pending.attachedDocuments) suppressedIds.current.delete(document.id);
        if (pendingArchive.current?.id === entry.id) {
          pendingArchive.current = null;
          if (archiveTimer.current) clearTimeout(archiveTimer.current);
          archiveTimer.current = null;
        }
        const message = authErrorMessage(cause, 'Could not archive the record');
        if (mounted.current) {
          restorePending(pending);
          setToast({ message });
        }
        showAlert('Could not archive', message);
      }
    })();
  }

  async function reviewAssetAccess(asset: FinancialAsset) {
    setBusy(true);
    setFormError(null);
    try {
      const saved = await assetApi.updateAsset(asset.id, { lastReviewedAt: new Date().toISOString() });
      setEditingAsset(saved);
      setAssets((current) => current.map((item) => (item.id === saved.id ? saved : item)));
      setToast({ message: 'Access choice saved. This record stays private.' });
    } catch (cause) {
      setFormError(authErrorMessage(cause, 'Could not save the access choice'));
    } finally {
      setBusy(false);
    }
  }

  async function reviewDocumentAccess(document: VaultDocument) {
    setBusy(true);
    setFormError(null);
    try {
      const saved = await documentApi.updateDocument(document.id, { lastReviewedAt: new Date().toISOString() });
      setEditing(saved);
      setDocuments((current) => current.map((item) => (item.id === saved.id ? saved : item)));
      if (saved.assetId) {
        const asset = await assetApi.getAsset(saved.assetId);
        setAssets((current) => current.map((item) => (item.id === asset.id ? asset : item)));
      }
      setToast({ message: 'Access choice saved. This record stays private.' });
    } catch (cause) {
      setFormError(authErrorMessage(cause, 'Could not save the access choice'));
    } finally {
      setBusy(false);
    }
  }

  async function share(entry: VaultEntry) {
    try {
      if (entry.kind === 'asset') {
        const updated = await assetApi.updateAsset(entry.id, { familyAccessible: !entry.shared });
        setAssets((current) => current.map((asset) => (asset.id === updated.id ? updated : asset)));
        setToast({ message: updated.familyAccessible ? `${updated.assetName} is shared` : `${updated.assetName} is private` });
        return;
      }
      const updated = await documentApi.updateDocument(entry.id, { isSharedWithFamily: !entry.shared });
      setDocuments((current) => current.map((document) => (document.id === updated.id ? updated : document)));
      setToast({ message: updated.isSharedWithFamily ? `${updated.fileName} is shared` : `${updated.fileName} is private` });
    } catch (cause) {
      setToast({ message: authErrorMessage(cause, 'Could not update sharing') });
    }
  }

  async function openNominees(entry: VaultEntry) {
    const assetId = entry.kind === 'asset' ? entry.id : entry.assetId;
    const asset = assets.find((item) => item.id === assetId);
    if (!asset) return;
    setFormError(null);
    setNomineeAsset(asset);
    try {
      setNominees(await assetApi.listNominees(asset.id));
    } catch (cause) {
      setFormError(authErrorMessage(cause, 'Could not load nominees'));
    }
  }

  async function saveNominee(name: string, share: string, nomineeId: string | null) {
    if (!nomineeAsset) return;
    setBusy(true);
    setFormError(null);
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
    } catch (cause) {
      setFormError(authErrorMessage(cause, 'Could not save the nominee'));
      throw cause;
    } finally {
      setBusy(false);
    }
  }

  async function removeNominee(nominee: AssetNominee) {
    if (!nomineeAsset) return;
    try {
      await assetApi.deleteNominee(nomineeAsset.id, nominee.id);
      setNominees((current) => current.filter((item) => item.id !== nominee.id));
    } catch (cause) {
      setFormError(authErrorMessage(cause, 'Could not remove the nominee'));
    }
  }

  function categoryForEntry(entry: VaultEntry): string {
    if (entry.kind === 'asset') {
      const asset = assets.find((item) => item.id === entry.id);
      return VAULT_GROUPS.find((group) => asset && group.assets.includes(asset.assetType))?.id ?? 'other';
    }
    const document = documents.find((item) => item.id === entry.id);
    const type = document?.documentType ?? 'OTHER';
    return VAULT_GROUPS.find((group) => group.documents.includes(type))?.id ?? 'other';
  }

  async function openRecord(entry: VaultEntry) {
    if (entry.status === 'attention') {
      showCategory(categoryForEntry(entry));
      return;
    }
    if (entry.kind === 'asset') {
      showCategory(categoryForEntry(entry));
      return;
    }
    await openDocument(entry);
  }

  async function openDocument(entry: VaultEntry) {
    const document = documents.find((item) => item.id === entry.id);
    if (!document || !hasFile(document)) {
      setToast({ message: 'Upload a file before downloading' });
      return;
    }
    try {
      await documentApi.downloadDocument(document);
      setToast({ message: `${document.fileName} opened` });
    } catch (cause) {
      setToast({ message: authErrorMessage(cause, 'Could not download the document') });
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <StitchHeader title="Vault" />
      </View>
      <ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}>
        {missing ? <Text style={styles.notice}>Set up your family before recording assets.</Text> : null}
        <VaultSummary
          total={recordTotal}
          documented={documentedCount}
          attention={attentionCount}
          documents={summary?.documentCount ?? documents.length}
          privateCount={summary?.privateCount ?? 0}
          shared={summary?.sharedCount ?? 0}
          retrieval={retrieval}
          selected={filter}
          onSelect={selectFilter}
          onOpenRecords={() => router.push({ pathname: '/vault-category', params: { id: 'all' } })}
          onOpenDocuments={() => router.push({ pathname: '/vault-category', params: { id: 'all', view: 'documents' } })}
          onOpenPrivate={() => router.push({ pathname: '/vault-category', params: { id: 'all', view: 'private' } })}
          onOpenShared={() => router.push({ pathname: '/vault-category', params: { id: 'all', view: 'shared' } })}
          onRetrieval={() => router.push('/family')}
        />
        <AssetClassChips
          activeId={chip}
          counts={classCounts}
          onChange={(id) => {
            setCategory(null);
            setChip(id);
            scrollRef.current?.scrollTo({ y: categoriesOffset.current, animated: true });
          }}
        />
        <VaultQuickAdd
          onFile={(kind) => {
            setEditing(null);
            setSheetType(kind);
            setFormError(null);
            setSheetOpen(true);
          }}
          onAsset={(kind) => {
            setEditingAsset(null);
            setAssetType(kind);
            setFormError(null);
            setAssetOpen(true);
          }}
          onRecord={(label) => {
            setToast({ message: `${label} can be noted here. Record it as an asset, document, or insurance.` });
          }}
        />
        <View onLayout={(event) => { categoriesOffset.current = event.nativeEvent.layout.y; }}>
          <VaultCategories
            metrics={CHIP_BOXES[chip] ? metrics.filter((metric) => CHIP_BOXES[chip]?.includes(metric.id)) : metrics}
            selectedId={category}
            onOpen={(metric) => showCategory(metric.id)}
          />
        </View>
        {hasArchived ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/vault-archive')} style={styles.restore}>
            <MaterialSymbol ios="arrow.uturn.backward" android="unarchive" size={18} color="#0B4D47" />
            <Text style={styles.restoreLabel}>Unarchive records</Text>
          </Pressable>
        ) : null}
        <View onLayout={(event) => { activityOffset.current = event.nativeEvent.layout.y; }}>
          <RecentActivity
            entries={entries}
            filter={filter}
            filterCount={activity.length}
            onClearFilter={() => setFilter(null)}
            onViewFull={showFullVault}
            onOpen={(entry) => void openRecord(entry)}
            onShare={(entry) => void share(entry)}
            onNominees={(entry) => void openNominees(entry)}
            onArchive={(entry) => void archive(entry)}
            onEdit={(entry) => editRecord(entry)}
          />
        </View>
      </ScrollView>
      <AssetSheet
        visible={assetOpen}
        assetType={editingAsset?.assetType ?? assetType}
        initial={editingAsset ? {
          assetName: editingAsset.assetName,
          assetType: editingAsset.assetType,
          institutionName: editingAsset.institutionName ?? '',
          estimatedValue: editingAsset.estimatedValue == null ? '' : String(editingAsset.estimatedValue),
          familyAccessible: editingAsset.familyAccessible,
          renewalDate: editingAsset.renewalDate ?? '',
          maturityDate: editingAsset.maturityDate ?? '',
          policyNumber: editingAsset.policyNumber ?? '',
          helpline: editingAsset.helpline ?? '',
          lastReviewedAt: editingAsset.lastReviewedAt,
        } : null}
        busy={busy}
        error={formError}
        onClose={() => { setAssetOpen(false); setEditingAsset(null); }}
        onSave={(draft) => void saveAsset(draft)}
        onReviewAccess={editingAsset ? () => void reviewAssetAccess(editingAsset) : undefined}
      />
      <NomineeSheet
        visible={nomineeAsset != null}
        assetName={nomineeAsset?.assetName ?? ''}
        nominees={nominees}
        busy={busy}
        error={formError}
        onClose={() => setNomineeAsset(null)}
        onSave={(name, share, nomineeId) => saveNominee(name, share, nomineeId)}
        onRemove={(nominee) => void removeNominee(nominee)}
      />
      <DocumentSheet
        visible={sheetOpen}
        documentType={editing?.documentType ?? sheetType}
        initial={editing ? { fileName: editing.fileName, documentType: editing.documentType ?? 'OTHER', isSharedWithFamily: editing.isSharedWithFamily, expiryDate: editing.expiryDate, lastReviewedAt: editing.lastReviewedAt } : null}
        busy={busy}
        error={formError}
        onClose={() => { setSheetOpen(false); setEditing(null); }}
        onSave={(draft) => void saveDocument(draft)}
        onReviewAccess={editing ? () => void reviewDocumentAccess(editing) : undefined}
      />
      {toast ? <VaultToast message={toast.message} onUndo={toast.onUndo} onDismiss={() => setToast(null)} /> : null}
    </View>
  );
}

async function saveDraftNominee(assetId: string, draft: AssetDraft): Promise<void> {
  const name = draft.nomineeName?.trim();
  if (!name) return;
  await assetApi.addNominee(assetId, {
    nomineeName: name,
    relationship: 'OTHER',
    percentageShare: draft.nomineeShare?.trim() ? Number(draft.nomineeShare) : null,
  });
}

const OLDER_LEGACY_NOTE = 'This is an older record setting. It does not mean the record has been released.';

function visibilityLabel(visibility: string | undefined, shared: boolean): string {
  if (visibility === 'HOUSEHOLD') return 'Household';
  if (visibility === 'SHARED') return 'Shared';
  if (visibility === 'LEGACY') return 'Legacy (older setting)';
  if (visibility === 'PRIVATE') return 'Private';
  return shared ? 'Household' : 'Private';
}

function toAssetEntry(asset: FinancialAsset): VaultEntry {
  const icon = assetIcon(asset);
  const attention = assetNeedsAttention(asset);
  return {
    id: asset.id,
    kind: 'asset',
    status: attention ? 'attention' : 'documented',
    title: asset.assetName,
    meta: assetMeta(asset),
    detail: assetDetail(asset),
    badge: visibilityLabel(asset.visibility, asset.familyAccessible),
    note: asset.visibility === 'LEGACY' ? OLDER_LEGACY_NOTE : undefined,
    shared: asset.familyAccessible,
    badgeTone: attention ? 'uploaded' : 'added',
    ios: icon.ios,
    android: icon.android,
    iconBackground: icon.background,
    iconColor: icon.color,
  };
}

function toEntry(document: VaultDocument): VaultEntry {
  const icon = documentIcon(document);
  const attention = needsAttention(document);
  return {
    id: document.id,
    kind: 'document',
    assetId: document.assetId,
    status: attention ? 'attention' : 'documented',
    title: document.fileName,
    meta: documentMeta(document),
    detail: documentDetail(document),
    badge: visibilityLabel(document.visibility, document.isSharedWithFamily),
    note: document.visibility === 'LEGACY' ? OLDER_LEGACY_NOTE : undefined,
    shared: document.isSharedWithFamily,
    badgeTone: attention ? 'uploaded' : 'added',
    ios: icon.ios,
    android: icon.android,
    iconBackground: icon.background,
    iconColor: icon.color,
  };
}

function retrievalLabel(names: string[]): string {
  if (names.length === 0) return 'No emergency contact saved for retrieval';
  if (names.length === 1) return `${names[0]} can claim emergency retrieval`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} can claim emergency retrieval`;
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
    paddingTop: 12,
    paddingBottom: 32,
    gap: 18,
  },
  notice: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    color: stitchColors.onSurfaceVariant,
  },
  restore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#E5F3F0',
  },
  restoreLabel: {
    fontFamily: stitchFontFamily,
    fontSize: 14,
    fontWeight: '700',
    color: '#0B4D47',
  },
});
