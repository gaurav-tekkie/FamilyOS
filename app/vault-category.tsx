import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ArchiveBulkBar, ArchiveCheck } from '@/components/archive/ArchiveBulkBar';
import { AssetSheet, type AssetDraft } from '@/components/vault/AssetSheet';
import { DocumentSheet, type DocumentDraft } from '@/components/vault/DocumentSheet';
import { NomineeSheet } from '@/components/vault/NomineeSheet';
import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { VaultToast } from '@/components/vault/VaultToast';
import { ScreenNotice } from '@/components/ui/ScreenNotice';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import * as assetApi from '@/lib/assets/api';
import type { AssetNominee } from '@/lib/assets/api';
import { assetDetail, assetMeta } from '@/lib/assets/present';
import type { AssetType, FinancialAsset } from '@/lib/assets/types';
import { authErrorMessage } from '@/lib/auth/errors';
import * as documentApi from '@/lib/documents/api';
import { captureDocumentPhoto } from '@/lib/documents/capture-photo';
import { documentDetail, documentMeta, hasFile, needsAttention } from '@/lib/documents/present';
import type { DocumentCategory, PickedFile, VaultDocument } from '@/lib/documents/types';
import { showAlert } from '@/lib/ui/alert';
import { confirmDuplicateSave, duplicateAsset, duplicateDocument } from '@/lib/vault/duplicate';
import { documentTypeForAsset, vaultGroup } from '@/lib/vault/groups';
import { assetKindLabel, documentKindLabel, optionalDate, quickAddChoices, type QuickAddChoice } from '@/lib/vault/quick-add';

export default function VaultCategoryScreen() {
  const { id, choice } = useLocalSearchParams<{ id?: string; choice?: string }>();
  const insets = useSafeAreaInsets();
  const bottomInset = Platform.OS === 'android' ? Math.max(insets.bottom, 48) : insets.bottom;
  const openedChoice = useRef(false);
  const group = vaultGroup(typeof id === 'string' ? id : undefined);
  const title = group?.title ?? 'Full vault';
  const [assets, setAssets] = useState<FinancialAsset[]>([]);
  const [documents, setDocuments] = useState<VaultDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<VaultDocument | null>(null);
  const [editingAsset, setEditingAsset] = useState<FinancialAsset | null>(null);
  const [addingDocument, setAddingDocument] = useState(false);
  const [addingAsset, setAddingAsset] = useState(false);
  const [chooserOpen, setChooserOpen] = useState(false);
  const [assetKind, setAssetKind] = useState<AssetType>(group?.assets[0] ?? 'BANK_ACCOUNT');
  const [documentKind, setDocumentKind] = useState<DocumentCategory>(group?.documents[0] ?? 'OTHER');
  const [error, setError] = useState<string | null>(null);
  const [nomineeAsset, setNomineeAsset] = useState<FinancialAsset | null>(null);
  const [nominees, setNominees] = useState<AssetNominee[]>([]);
  const [nomineeError, setNomineeError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const [hidingId, setHidingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const pendingArchive = useRef<{ id: string; kind: 'document' | 'asset'; document?: VaultDocument; asset?: FinancialAsset; attachedDocuments: VaultDocument[]; cancelled: boolean; committed: boolean; reverted: boolean } | null>(null);
  const archiveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressedIds = useRef(new Set<string>());
  const revivingIds = useRef(new Set<string>());
  const mounted = useRef(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [holdings, files] = await Promise.all([
        group ? Promise.all(group.assets.map((assetType) => assetApi.listAssets(assetType))).then((groups) => groups.flat()) : assetApi.listAssets(),
        documentApi.listDocuments(),
      ]);
      const visibleAssets = holdings.filter((asset) => !group || group.assets.includes(asset.assetType));
      const visibleFiles = files.filter((document) => !group || group.documents.includes(document.documentType ?? 'OTHER'));
      for (const id of suppressedIds.current) {
        if (!visibleAssets.some((asset) => asset.id === id) && !visibleFiles.some((document) => document.id === id)) {
          suppressedIds.current.delete(id);
        }
      }
      for (const id of revivingIds.current) {
        if (visibleAssets.some((asset) => asset.id === id) || visibleFiles.some((document) => document.id === id)) {
          revivingIds.current.delete(id);
        }
      }
      setAssets((current) => [
        ...current.filter((asset) => revivingIds.current.has(asset.id) && !visibleAssets.some((item) => item.id === asset.id)),
        ...visibleAssets.filter((asset) => !suppressedIds.current.has(asset.id)),
      ]);
      setDocuments((current) => [
        ...current.filter((document) => revivingIds.current.has(document.id) && !visibleFiles.some((item) => item.id === document.id)),
        ...visibleFiles.filter((document) => !suppressedIds.current.has(document.id)),
      ]);
      setSelected(new Set());
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not open this category'));
    } finally {
      setLoading(false);
    }
  }, [group]);

  useEffect(() => () => {
    mounted.current = false;
    if (archiveTimer.current) clearTimeout(archiveTimer.current);
  }, []);

  useEffect(() => {
    if (!toast || toast.onUndo) return;
    const timeout = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timeout);
  }, [toast]);

  useFocusEffect(useCallback(() => {
    void load();
    if (openedChoice.current || typeof choice !== 'string') return;
    const match = quickAddChoices(group).find((item) => item.id === choice);
    if (!match) return;
    openedChoice.current = true;
    if (match.kind === 'asset') {
      setAssetKind(match.assetType);
      setAddingAsset(true);
      return;
    }
    setDocumentKind(match.documentType);
    setAddingDocument(true);
  }, [load, choice, group]));

  const linkedAssetIds = new Set(assets.map((asset) => asset.id));
  const standaloneDocuments = documents.filter((document) => document.id !== hidingId && (!document.assetId || !linkedAssetIds.has(document.assetId)));
  const flaggedAssets = assets.filter((asset) => asset.id !== hidingId && assetAttention(asset) !== null);
  const flaggedDocuments = standaloneDocuments.filter((document) => documentAttention(document) !== null);
  const readyAssets = assets.filter((asset) => asset.id !== hidingId && assetAttention(asset) === null);
  const readyDocuments = standaloneDocuments.filter((document) => documentAttention(document) === null);
  const choices = quickAddChoices(group);
  const showQuickAdd = !loading;
  const empty = !loading && assets.length === 0 && documents.length === 0;
  const fullVault = group == null;
  const visibleDocuments = [...flaggedDocuments, ...readyDocuments];
  const visibleAssets = [...flaggedAssets, ...readyAssets];
  const visibleKeys = [
    ...visibleDocuments.map((document) => documentKey(document.id)),
    ...visibleAssets.map((asset) => assetKey(asset.id)),
  ];
  const attentionCount = flaggedAssets.length + flaggedDocuments.length;

  async function fixAsset(asset: FinancialAsset) {
    const reason = assetAttention(asset);
    setBusyId(asset.id);
    setError(null);
    try {
      if (reason === 'No document is filed') {
        const picked = await pickFile();
        if (!picked) return;
        await documentApi.filePickedDocument(picked, documentTypeForAsset(asset.assetType), asset.familyAccessible, {
          id: asset.id,
          name: asset.assetName,
        });
        await assetApi.updateAsset(asset.id, { documentAvailable: true });
      } else if (reason === 'This record is not active') {
        await assetApi.updateAsset(asset.id, { assetStatus: 'ACTIVE' });
      } else {
        await assetApi.updateAsset(asset.id, {
          renewalDate: dueSoon(asset.renewalDate) ? null : asset.renewalDate,
          maturityDate: dueSoon(asset.maturityDate) ? null : asset.maturityDate,
        });
      }
      await load();
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not update this record'));
    } finally {
      setBusyId(null);
    }
  }

  async function createDocument(draft: DocumentDraft) {
    if (duplicateDocument(documents, draft)) {
      const proceed = await confirmDuplicateSave(draft.fileName, documentKindLabel(draft.documentType));
      if (!proceed) return;
    }
    setBusyId('create');
    setError(null);
    const expiryDate = optionalDate(draft.expiryDate);
    if (expiryDate === 'invalid') {
      setError('Enter the expiry date as YYYY-MM-DD');
      setBusyId(null);
      return;
    }
    try {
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
      setAddingDocument(false);
      setDocuments((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not save the document'));
    } finally {
      setBusyId(null);
    }
  }

  async function createAsset(draft: AssetDraft) {
    if (duplicateAsset(assets, draft)) {
      const proceed = await confirmDuplicateSave(draft.assetName, assetKindLabel(draft.assetType));
      if (!proceed) return;
    }
    setBusyId('create');
    setError(null);
    try {
      const renewalDate = optionalDate(draft.renewalDate);
      const maturityDate = optionalDate(draft.maturityDate);
      if (renewalDate === 'invalid' || maturityDate === 'invalid') {
        setError('Enter dates as YYYY-MM-DD');
        setBusyId(null);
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
      });
      let saved = created;
      try {
        const filed = await fileAssetDocument(created, draft);
        saved = filed.asset;
        if (filed.document) {
          const document = filed.document;
          setDocuments((current) => [document, ...current.filter((item) => item.id !== document.id)]);
        }
      } catch (cause) {
        await assetApi.deleteAsset(created.id).catch(() => undefined);
        throw cause;
      }
      await saveDraftNominee(saved.id, draft);
      setAddingAsset(false);
      setAssets((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not save the record'));
    } finally {
      setBusyId(null);
    }
  }

  async function saveDocument(draft: DocumentDraft) {
    if (!editing) return;
    if (duplicateDocument(documents, draft, editing.id)) {
      const proceed = await confirmDuplicateSave(draft.fileName, documentKindLabel(draft.documentType));
      if (!proceed) return;
    }
    setBusyId(editing.id);
    setError(null);
    try {
      const expiryDate = optionalDate(draft.expiryDate);
      if (expiryDate === 'invalid') {
        setError('Enter the expiry date as YYYY-MM-DD');
        setBusyId(null);
        return;
      }
      let saved = await documentApi.updateDocument(editing.id, {
        fileName: draft.fileName,
        documentType: draft.documentType,
        isSharedWithFamily: draft.isSharedWithFamily,
        expiryDate,
      });
      if (draft.file) saved = await documentApi.uploadDocument(editing.id, draft.file);
      setEditing(null);
      setDocuments((current) => current.map((item) => (item.id === saved.id ? saved : item)));
      void load();
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not update this document'));
    } finally {
      setBusyId(null);
    }
  }

  function restorePending(pending: { document?: VaultDocument; asset?: FinancialAsset; attachedDocuments?: VaultDocument[] }) {
    if (pending.document) {
      const document = pending.document;
      setDocuments((current) => current.some((item) => item.id === document.id) ? current : [document, ...current]);
    }
    if (pending.attachedDocuments && pending.attachedDocuments.length > 0) {
      const attachedDocuments = pending.attachedDocuments;
      setDocuments((current) => {
        const ids = new Set(current.map((item) => item.id));
        return [...attachedDocuments.filter((item) => !ids.has(item.id)), ...current];
      });
    }
    if (pending.asset) {
      const asset = pending.asset;
      setAssets((current) => current.some((item) => item.id === asset.id) ? current : [asset, ...current]);
    }
  }

  async function undoArchive(pending: { id: string; kind: 'document' | 'asset'; reverted: boolean }) {
    if (pending.reverted) return;
    pending.reverted = true;
    const request = pending.kind === 'asset' ? assetApi.restoreAsset(pending.id) : documentApi.restoreDocument(pending.id);
    try {
      await request;
      revivingIds.current.delete(pending.id);
    } catch (cause) {
      const message = authErrorMessage(cause, 'Could not undo the archive');
      revivingIds.current.delete(pending.id);
      suppressedIds.current.add(pending.id);
      if (mounted.current) {
        setHidingId(pending.id);
        setError(message);
      }
      showAlert('Could not undo', message);
    }
  }

  function beginArchive(item: { id: string; kind: 'document' | 'asset'; name: string; document?: VaultDocument; asset?: FinancialAsset }) {
    if (pendingArchive.current && pendingArchive.current.id !== item.id) {
      pendingArchive.current = null;
      if (archiveTimer.current) clearTimeout(archiveTimer.current);
      archiveTimer.current = null;
    }
    const attachedDocuments = item.asset ? documents.filter((document) => document.assetId === item.asset?.id) : [];
    const pending = { id: item.id, kind: item.kind, document: item.document, asset: item.asset, attachedDocuments, cancelled: false, committed: false, reverted: false };
    pendingArchive.current = pending;
    suppressedIds.current.add(item.id);
    for (const document of attachedDocuments) suppressedIds.current.add(document.id);
    setHidingId(item.id);
    if (archiveTimer.current) clearTimeout(archiveTimer.current);
    const undo = () => {
      if (pending.cancelled || pendingArchive.current?.id !== item.id) return;
      pending.cancelled = true;
      pendingArchive.current = null;
      if (archiveTimer.current) clearTimeout(archiveTimer.current);
      archiveTimer.current = null;
      suppressedIds.current.delete(item.id);
      for (const document of pending.attachedDocuments) suppressedIds.current.delete(document.id);
      if (pending.committed) {
        revivingIds.current.add(item.id);
        for (const document of pending.attachedDocuments) revivingIds.current.add(document.id);
      }
      setHidingId((current) => (current === item.id ? null : current));
      restorePending(pending);
      setToast(null);
      if (pending.committed) void undoArchive(pending);
    };
    setToast({ message: `${item.name} archived`, onUndo: undo });
    archiveTimer.current = setTimeout(() => {
      if (pendingArchive.current?.id === item.id) pendingArchive.current = null;
      setToast((current) => (current?.onUndo === undo ? null : current));
      if ((pending.committed || pending.cancelled) && mounted.current) {
        setHidingId((current) => (current === item.id ? null : current));
      }
    }, 5000);
    void (async () => {
      try {
        if (pending.kind === 'asset') await assetApi.deleteAsset(pending.id);
        else await documentApi.deleteDocument(pending.id);
        pending.committed = true;
        if (pending.cancelled) {
          revivingIds.current.add(item.id);
          await undoArchive(pending);
          return;
        }
        if (!mounted.current) return;
        if (pending.document) setDocuments((current) => current.filter((row) => row.id !== pending.id));
        if (pending.asset) {
          const attached = new Set(pending.attachedDocuments.map((document) => document.id));
          setAssets((current) => current.filter((row) => row.id !== pending.id));
          if (attached.size > 0) setDocuments((current) => current.filter((row) => !attached.has(row.id)));
        }
        setHidingId((current) => (current === pending.id ? null : current));
      } catch (cause) {
        if (pending.cancelled) return;
        pending.cancelled = true;
        suppressedIds.current.delete(item.id);
        for (const document of pending.attachedDocuments) suppressedIds.current.delete(document.id);
        if (pendingArchive.current?.id === item.id) {
          pendingArchive.current = null;
          if (archiveTimer.current) clearTimeout(archiveTimer.current);
          archiveTimer.current = null;
        }
        const message = authErrorMessage(cause, 'Could not archive this record');
        if (mounted.current) {
          restorePending(pending);
          setHidingId((current) => (current === pending.id ? null : current));
          setError(message);
          setToast({ message });
        }
        showAlert('Could not archive', message);
      }
    })();
  }

  function askDelete(document: VaultDocument) {
    beginArchive({ id: document.id, kind: 'document', name: document.fileName, document });
  }

  async function saveAsset(draft: AssetDraft) {
    if (!editingAsset) return;
    if (duplicateAsset(assets, draft, editingAsset.id)) {
      const proceed = await confirmDuplicateSave(draft.assetName, assetKindLabel(draft.assetType));
      if (!proceed) return;
    }
    setBusyId(editingAsset.id);
    setError(null);
    try {
      const renewalDate = optionalDate(draft.renewalDate);
      const maturityDate = optionalDate(draft.maturityDate);
      if (renewalDate === 'invalid' || maturityDate === 'invalid') {
        setError('Enter dates as YYYY-MM-DD');
        setBusyId(null);
        return;
      }
      let saved = await assetApi.updateAsset(editingAsset.id, {
        assetName: draft.assetName,
        assetType: draft.assetType,
        institutionName: draft.institutionName || null,
        estimatedValue: draft.estimatedValue ? Number(draft.estimatedValue) : null,
        familyAccessible: draft.familyAccessible,
        renewalDate,
        maturityDate,
      });
      const filed = await fileAssetDocument(saved, draft);
      saved = filed.asset;
      if (filed.document) {
        const document = filed.document;
        setDocuments((current) => [document, ...current.filter((item) => item.id !== document.id)]);
      }
      await saveDraftNominee(saved.id, draft);
      setEditingAsset(null);
      setAssets((current) => current.map((item) => (item.id === saved.id ? saved : item)));
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not update this record'));
    } finally {
      setBusyId(null);
    }
  }

  function askDeleteAsset(asset: FinancialAsset) {
    beginArchive({ id: asset.id, kind: 'asset', name: asset.assetName, asset });
  }

  function toggleSelected(key: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function toggleAll() {
    setSelected(selected.size === visibleKeys.length ? new Set() : new Set(visibleKeys));
  }

  function confirmDeleteSelected() {
    const count = selected.size;
    if (count === 0) return;
    showAlert('Delete all', `Remove ${count} ${count === 1 ? 'record' : 'records'} from the vault? You can restore them later from Unarchive records.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete all', style: 'destructive', onPress: () => void deleteSelected() },
    ]);
  }

  async function deleteSelected() {
    if (pendingArchive.current) pendingArchive.current = null;
    const chosenDocuments = visibleDocuments.filter((document) => selected.has(documentKey(document.id)));
    const chosenAssets = visibleAssets.filter((asset) => selected.has(assetKey(asset.id)));
    setBusyId('bulk');
    setError(null);
    const archivedDocuments: VaultDocument[] = [];
    const archivedAssets: FinancialAsset[] = [];
    const failures: string[] = [];
    for (const document of chosenDocuments) {
      try {
        await documentApi.deleteDocument(document.id);
        archivedDocuments.push(document);
      } catch (cause) {
        failures.push(authErrorMessage(cause, document.fileName));
      }
    }
    for (const asset of chosenAssets) {
      try {
        await assetApi.deleteAsset(asset.id);
        archivedAssets.push(asset);
      } catch (cause) {
        failures.push(authErrorMessage(cause, asset.assetName));
      }
    }
    const removedDocuments = new Set(archivedDocuments.map((document) => document.id));
    const removedAssets = new Set(archivedAssets.map((asset) => asset.id));
    if (removedDocuments.size > 0) setDocuments((current) => current.filter((document) => !removedDocuments.has(document.id)));
    if (removedAssets.size > 0) {
      setAssets((current) => current.filter((asset) => !removedAssets.has(asset.id)));
      setDocuments((current) => current.filter((document) => !document.assetId || !removedAssets.has(document.assetId)));
    }
    setSelected((current) => {
      const next = new Set(current);
      for (const document of archivedDocuments) next.delete(documentKey(document.id));
      for (const asset of archivedAssets) next.delete(assetKey(asset.id));
      return next;
    });
    const removed = archivedDocuments.length + archivedAssets.length;
    if (removed > 0) {
      const undo = () => {
        void (async () => {
          try {
            await Promise.all([
              ...archivedDocuments.map((document) => documentApi.restoreDocument(document.id)),
              ...archivedAssets.map((asset) => assetApi.restoreAsset(asset.id)),
            ]);
            setToast(null);
            await load();
          } catch (cause) {
            setError(authErrorMessage(cause, 'Could not restore every record'));
          }
        })();
      };
      setToast({ message: removed === 1 ? '1 record archived' : `${removed} records archived`, onUndo: undo });
    }
    if (failures.length > 0) {
      const message = failures[0] ?? 'Could not archive every selected record';
      setError(message);
      showAlert('Could not archive', message);
    }
    setBusyId(null);
  }

  async function fixDocument(document: VaultDocument) {
    const reason = documentAttention(document);
    setBusyId(document.id);
    setError(null);
    try {
      if (reason === 'File is missing') {
        const picked = await pickFile();
        if (!picked) return;
        await documentApi.uploadDocument(document.id, picked);
      } else {
        await documentApi.updateDocument(document.id, { expiryDate: null });
      }
      await load();
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not update this document'));
    } finally {
      setBusyId(null);
    }
  }

  async function openNominees(asset: FinancialAsset) {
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
    setBusyId('nominee');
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
    } catch (cause) {
      setNomineeError(authErrorMessage(cause, 'Could not save the nominee'));
      throw cause;
    } finally {
      setBusyId(null);
    }
  }

  function nomineeAction(document: VaultDocument) {
    const asset = document.assetId ? assets.find((item) => item.id === document.assetId && acceptsNominee(item)) : undefined;
    return asset ? () => void openNominees(asset) : undefined;
  }

  async function removeNominee(nominee: AssetNominee) {
    if (!nomineeAsset) return;
    try {
      await assetApi.deleteNominee(nomineeAsset.id, nominee.id);
      setNominees((current) => current.filter((item) => item.id !== nominee.id));
    } catch (cause) {
      setNomineeError(authErrorMessage(cause, 'Could not remove the nominee'));
    }
  }

  function openChoice(choice: QuickAddChoice) {
    setChooserOpen(false);
    setError(null);
    if (choice.kind === 'asset') {
      setAssetKind(choice.assetType);
      setAddingAsset(true);
      return;
    }
    setDocumentKind(choice.documentType);
    setAddingDocument(true);
  }

  return (
    <View style={styles.screen}>
      <SafeAreaView edges={['top']} style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
          <MaterialSymbol ios="chevron.left" android="arrow_back" size={22} color={stitchColors.onSurface} />
        </Pressable>
        <Text style={styles.title}>{title}</Text>
      </SafeAreaView>
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? <ActivityIndicator color={stitchColors.primaryContainer} /> : null}
        {attentionCount > 0 ? (
          <Text style={styles.notice}>
            {attentionCount === 1 ? '1 record needs attention.' : `${attentionCount} records need attention.`} Use Fix to clear it.
          </Text>
        ) : null}
        {fullVault && visibleKeys.length > 0 ? (
          <ArchiveBulkBar
            total={visibleKeys.length}
            selectedCount={selected.size}
            disabled={busyId != null}
            onToggleAll={toggleAll}
            onDeleteSelected={confirmDeleteSelected}
          />
        ) : null}
        {empty ? <Text style={styles.empty}>Nothing is filed in {title.toLowerCase()} yet.</Text> : null}
        {showQuickAdd ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              const [only] = choices;
              if (choices.length === 1 && only) {
                openChoice(only);
                return;
              }
              setChooserOpen(true);
            }}
            style={({ pressed }) => [styles.quickAdd, pressed && styles.quickAddPressed]}>
            <View style={styles.quickAddIcon}>
              <MaterialSymbol ios="plus" android="add" size={20} color={stitchColors.secondary} />
            </View>
            <View style={styles.quickAddCopy}>
              <Text style={styles.quickAddTitle}>Need to record something new?</Text>
              <Text style={styles.quickAddDetail}>{choices.length === 1 ? `Add a ${choices[0]?.label.toLowerCase()}` : 'Choose a record or document'}</Text>
            </View>
            <View style={styles.quickAddButton}>
              <Text style={styles.quickAddButtonLabel}>Quick Add</Text>
            </View>
          </Pressable>
        ) : null}
        {flaggedDocuments.map((document) => (
          <RecordRow
            key={document.id}
            title={document.fileName}
            detail={`${documentMeta(document)} · ${documentAttention(document)}`}
            action={busyId === document.id ? 'Saving...' : fixLabel(documentAttention(document))}
            disabled={busyId === document.id}
            flagged
            selected={fullVault && selected.has(documentKey(document.id))}
            onSelect={fullVault ? () => toggleSelected(documentKey(document.id)) : undefined}
            onPress={() => void fixDocument(document)}
            onUpdate={() => setEditing(document)}
            onDelete={() => askDelete(document)}
            onNominee={nomineeAction(document)}
          />
        ))}
        {flaggedAssets.map((asset) => (
          <RecordRow
            key={asset.id}
            title={asset.assetName}
            detail={`${assetMeta(asset)} · ${assetAttention(asset)}`}
            action={busyId === asset.id ? 'Saving...' : fixLabel(assetAttention(asset))}
            disabled={busyId === asset.id}
            flagged
            selected={fullVault && selected.has(assetKey(asset.id))}
            onSelect={fullVault ? () => toggleSelected(assetKey(asset.id)) : undefined}
            onPress={() => void fixAsset(asset)}
            onUpdate={() => setEditingAsset(asset)}
            onDelete={() => askDeleteAsset(asset)}
            onNominee={acceptsNominee(asset) ? () => void openNominees(asset) : undefined}
          />
        ))}
        {readyAssets.map((asset) => {
          const attachment = documents.find((document) => document.assetId === asset.id && hasFile(document));
          const notes = asset.assetType === 'EMERGENCY_INFO' ? asset.notes?.trim() : '';
          return (
            <RecordRow
              key={asset.id}
              title={asset.assetName}
              detail={notes || `${assetMeta(asset)} · ${assetDetail(asset)}`}
              action={attachment ? 'Open' : notes ? 'View' : undefined}
              onPress={attachment ? () => void openDocument(attachment, setError) : notes ? () => showAlert(asset.assetName, notes) : undefined}
              selected={fullVault && selected.has(assetKey(asset.id))}
              onSelect={fullVault ? () => toggleSelected(assetKey(asset.id)) : undefined}
              onUpdate={() => setEditingAsset(asset)}
              onDelete={() => askDeleteAsset(asset)}
              onNominee={acceptsNominee(asset) ? () => void openNominees(asset) : undefined}
            />
          );
        })}
        {readyDocuments.map((document) => (
          <RecordRow
            key={document.id}
            title={document.fileName}
            detail={`${documentMeta(document)} · ${documentDetail(document)}`}
            action="Open"
            onPress={() => void openDocument(document, setError)}
            selected={fullVault && selected.has(documentKey(document.id))}
            onSelect={fullVault ? () => toggleSelected(documentKey(document.id)) : undefined}
            onUpdate={() => setEditing(document)}
            onDelete={() => askDelete(document)}
            onNominee={nomineeAction(document)}
          />
        ))}
      </ScrollView>
      <Modal visible={chooserOpen} transparent animationType="fade" onRequestClose={() => setChooserOpen(false)}>
        <Pressable style={styles.chooserBackdrop} onPress={() => setChooserOpen(false)}>
          <Pressable style={[styles.chooserSheet, { paddingBottom: 20 + bottomInset }]} onPress={() => {}}>
            <Text style={styles.chooserTitle}>Add to {title}</Text>
            {choices.map((choice) => (
              <Pressable key={choice.id} accessibilityRole="button" onPress={() => openChoice(choice)} style={styles.chooserChoice}>
                <MaterialSymbol ios={choice.ios} android={choice.android} size={18} color={stitchColors.secondary} />
                <Text style={styles.chooserLabel}>{choice.label}</Text>
              </Pressable>
            ))}
            <View style={{ height: bottomInset }} />
          </Pressable>
        </Pressable>
      </Modal>
      <DocumentSheet
        visible={editing != null || addingDocument}
        documentType={editing?.documentType ?? documentKind}
        initial={editing ? { fileName: editing.fileName, documentType: editing.documentType ?? 'OTHER', isSharedWithFamily: editing.isSharedWithFamily, expiryDate: editing.expiryDate } : null}
        busy={busyId === editing?.id || busyId === 'create'}
        error={error}
        onClose={() => { setEditing(null); setAddingDocument(false); }}
        onSave={(draft) => void (editing ? saveDocument(draft) : createDocument(draft))}
      />
      <AssetSheet
        visible={editingAsset != null || addingAsset}
        assetType={editingAsset?.assetType ?? assetKind}
        initial={editingAsset ? {
          assetName: editingAsset.assetName,
          assetType: editingAsset.assetType,
          institutionName: editingAsset.institutionName ?? '',
          estimatedValue: editingAsset.estimatedValue == null ? '' : String(editingAsset.estimatedValue),
          familyAccessible: editingAsset.familyAccessible,
          renewalDate: editingAsset.renewalDate ?? '',
          maturityDate: editingAsset.maturityDate ?? '',
        } : null}
        busy={busyId === editingAsset?.id || busyId === 'create'}
        error={error}
        onClose={() => { setEditingAsset(null); setAddingAsset(false); }}
        onSave={(draft) => void (editingAsset ? saveAsset(draft) : createAsset(draft))}
      />
      <NomineeSheet
        visible={nomineeAsset != null}
        assetName={nomineeAsset?.assetName ?? ''}
        nominees={nominees}
        busy={busyId === 'nominee'}
        error={nomineeError}
        onClose={() => setNomineeAsset(null)}
        onSave={saveNominee}
        onRemove={(nominee) => void removeNominee(nominee)}
      />
      {error ? <ScreenNotice message={error} onDismiss={() => setError(null)} bottom={toast ? 96 : 24} safe /> : null}
      {toast ? <VaultToast message={toast.message} onUndo={toast.onUndo} onDismiss={() => setToast(null)} /> : null}
    </View>
  );
}

function RecordRow({ title, detail, action, flagged, disabled, selected, onSelect, onPress, onUpdate, onDelete, onNominee }: {
  title: string;
  detail: string;
  action?: string;
  flagged?: boolean;
  disabled?: boolean;
  selected?: boolean;
  onSelect?: () => void;
  onPress?: () => void;
  onUpdate?: () => void;
  onDelete?: () => void;
  onNominee?: () => void;
}) {
  return (
    <View style={[styles.row, flagged && styles.flagged]}>
      {onSelect ? <ArchiveCheck selected={selected === true} label={`Select ${title}`} onPress={onSelect} /> : null}
      <View style={styles.copy}>
        <Text style={styles.rowTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.rowDetail} numberOfLines={2}>{detail}</Text>
        {onUpdate || onDelete || onNominee ? (
          <View style={styles.rowActions}>
            {onNominee ? (
              <Pressable accessibilityRole="button" onPress={onNominee}>
                <Text style={styles.link}>Add nominee</Text>
              </Pressable>
            ) : null}
            {onUpdate ? (
              <Pressable accessibilityRole="button" onPress={onUpdate}>
                <Text style={styles.link}>Update</Text>
              </Pressable>
            ) : null}
            {onDelete ? (
              <Pressable accessibilityRole="button" onPress={onDelete}>
                <Text style={styles.delete}>Delete</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
      {action && onPress ? (
        <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={styles.fix}>
          <Text style={styles.fixLabel}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function documentKey(id: string): string {
  return `document:${id}`;
}

function assetKey(id: string): string {
  return `asset:${id}`;
}

const DAY = 24 * 60 * 60 * 1000;

const NOMINEE_TYPES = new Set(['BANK_ACCOUNT', 'INVESTMENT', 'INSURANCE', 'LOAN', 'PROPERTY', 'GOLD']);

function acceptsNominee(asset: FinancialAsset): boolean {
  return NOMINEE_TYPES.has(asset.assetType);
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

function assetAttention(asset: FinancialAsset): string | null {
  if (asset.assetType === 'EMERGENCY_INFO') return null;
  if (!asset.documentAvailable) return 'No document is filed';
  if (asset.assetStatus === 'EXPIRED' || asset.assetStatus === 'INACTIVE') return 'This record is not active';
  if (dueSoon(asset.renewalDate)) return `Renews ${asset.renewalDate}`;
  if (dueSoon(asset.maturityDate)) return `Matures ${asset.maturityDate}`;
  return null;
}

function documentAttention(document: VaultDocument): string | null {
  if (!hasFile(document)) return 'File is missing';
  if (needsAttention(document) && document.expiryDate) return `Expires ${document.expiryDate}`;
  return null;
}

function fixLabel(reason: string | null): string {
  if (reason === 'No document is filed' || reason === 'File is missing') return 'Add file';
  if (reason === 'This record is not active') return 'Mark active';
  return 'Date handled';
}

function dueSoon(date: string | null): boolean {
  if (!date) return false;
  return new Date(`${date}T00:00:00`).getTime() - Date.now() <= 30 * DAY;
}

async function fileAssetDocument(asset: FinancialAsset, draft: AssetDraft): Promise<{ asset: FinancialAsset; document: VaultDocument | null }> {
  if (!draft.file) return { asset, document: null };
  const document = await documentApi.filePickedDocument(draft.file, documentTypeForAsset(asset.assetType), draft.familyAccessible, {
    id: asset.id,
    name: asset.assetName,
  });
  return { asset: await assetApi.updateAsset(asset.id, { documentAvailable: true }), document };
}

function chooseFileSource(): Promise<'file' | 'camera' | null> {
  if (Platform.OS === 'web') return Promise.resolve('file');
  return new Promise((resolve) => {
    showAlert('Add a file', undefined, [
      { text: 'Choose a file', onPress: () => resolve('file') },
      { text: 'Take a photo', onPress: () => resolve('camera') },
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
    ]);
  });
}

async function pickFile(): Promise<PickedFile | null> {
  const source = await chooseFileSource();
  if (source === 'camera') return captureDocumentPhoto();
  if (source !== 'file') return null;
  const result = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  return { uri: asset.uri, name: asset.name, mimeType: asset.mimeType ?? 'application/octet-stream', file: asset.file };
}

async function openDocument(document: VaultDocument, setError: (message: string | null) => void) {
  if (!hasFile(document)) {
    setError('This document does not have a file yet');
    return;
  }
  try {
    await documentApi.downloadDocument(document);
    setError(null);
  } catch (cause) {
    setError(authErrorMessage(cause, 'Could not open the document'));
  }
}

const styles = StyleSheet.create({
  chooserBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(27, 28, 26, 0.4)' },
  chooserSheet: { gap: 8, paddingHorizontal: 20, paddingTop: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: stitchColors.surface },
  chooserTitle: { fontFamily: stitchFontFamily, fontSize: 18, fontWeight: '700', color: stitchColors.onSurface, marginBottom: 4 },
  chooserChoice: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  chooserLabel: { fontFamily: stitchFontFamily, fontSize: 16, color: stitchColors.onSurface },
  screen: { flex: 1, backgroundColor: stitchColors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 12,
    backgroundColor: stitchColors.surface,
  },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontFamily: stitchFontFamily, fontSize: 20, fontWeight: '700', color: stitchColors.onSurface },
  content: { padding: 20, gap: 10, paddingBottom: 32 },
  notice: { fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 20, color: stitchColors.onSurface },
  error: { fontFamily: stitchFontFamily, fontSize: 14, color: stitchColors.error },
  empty: { fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 20, color: stitchColors.onSurfaceVariant },
  quickAdd: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
  },
  quickAddPressed: { opacity: 0.85 },
  quickAddIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.secondaryFixed,
  },
  quickAddCopy: { flex: 1, minWidth: 0, gap: 2 },
  quickAddTitle: { fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '700', color: stitchColors.onSurface },
  quickAddDetail: { fontFamily: stitchFontFamily, fontSize: 12, color: stitchColors.onSurfaceVariant },
  quickAddButton: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: stitchColors.secondary },
  quickAddButtonLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: stitchColors.onSecondary },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 14,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
  },
  flagged: { borderWidth: 1, borderColor: stitchColors.error },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 },
  link: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: stitchColors.secondary },
  delete: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: stitchColors.error },
  fix: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: stitchColors.secondaryFixed },
  fixLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: stitchColors.onSecondaryFixed },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  rowTitle: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '600', color: stitchColors.onSurface },
  rowDetail: { fontFamily: stitchFontFamily, fontSize: 12, color: stitchColors.onSurfaceVariant },
});
