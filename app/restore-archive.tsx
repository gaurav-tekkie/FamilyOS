import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ArchiveBulkBar, ArchiveCheck } from '@/components/archive/ArchiveBulkBar';
import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { ScreenNotice } from '@/components/ui/ScreenNotice';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { ApiError } from '@/lib/api/client';
import { showAlert } from '@/lib/ui/alert';
import * as emergencyApi from '@/lib/emergency/api';
import type { EmergencyContact } from '@/lib/emergency/api';
import * as familyApi from '@/lib/family/api';
import { relationshipText, sortMembers } from '@/lib/family/member-form';
import { singleName } from '@/lib/family/phonebook';
import type { FamilyMemberRecord } from '@/lib/family/types';

export default function RestoreArchiveScreen() {
  const [members, setMembers] = useState<FamilyMemberRecord[]>([]);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, savedContacts] = await Promise.all([familyApi.listMembers(true), emergencyApi.listContacts(true)]);
      const archivedMembers = sortMembers(rows.filter((member) => member.isDeleted));
      const archivedContacts = savedContacts.filter((contact) => contact.isDeleted);
      setMembers(archivedMembers);
      setContacts(archivedContacts);
      const visible = new Set([...archivedMembers.map((member) => memberKey(member.id)), ...archivedContacts.map((contact) => contactKey(contact.id))]);
      setSelected((current) => new Set([...current].filter((key) => visible.has(key))));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not load the archive');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  async function unarchive(member: FamilyMemberRecord) {
    setBusyId(member.id);
    setError(null);
    try {
      await familyApi.restoreMember(member.id);
      setMembers((current) => current.filter((item) => item.id !== member.id));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not restore the member');
    } finally {
      setBusyId(null);
    }
  }

  function confirmDeleteMember(member: FamilyMemberRecord) {
    showAlert('Delete family member', `Delete ${member.fullName} permanently? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteMember(member) },
    ]);
  }

  async function deleteMember(member: FamilyMemberRecord) {
    setBusyId(member.id);
    setError(null);
    try {
      await familyApi.purgeMember(member.id);
      setMembers((current) => current.filter((item) => item.id !== member.id));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not delete the member');
    } finally {
      setBusyId(null);
    }
  }

  async function unarchiveContact(contact: EmergencyContact) {
    setBusyId(contact.id);
    setError(null);
    try {
      await emergencyApi.restoreContact(contact.id);
      setContacts((current) => current.filter((item) => item.id !== contact.id));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not restore the contact');
    } finally {
      setBusyId(null);
    }
  }

  function confirmDeleteContact(contact: EmergencyContact) {
    showAlert('Delete emergency contact', `Delete ${contact.contactName ?? 'this contact'} permanently? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteContact(contact) },
    ]);
  }

  async function deleteContact(contact: EmergencyContact) {
    setBusyId(contact.id);
    setError(null);
    try {
      await emergencyApi.purgeContact(contact.id);
      setContacts((current) => current.filter((item) => item.id !== contact.id));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not delete the contact');
    } finally {
      setBusyId(null);
    }
  }

  const keys = [...members.map((member) => memberKey(member.id)), ...contacts.map((contact) => contactKey(contact.id))];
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
    for (const member of members.filter((member) => selected.has(memberKey(member.id)))) {
      try {
        await familyApi.restoreMember(member.id);
        setMembers((current) => current.filter((item) => item.id !== member.id));
        setSelected((current) => {
          const next = new Set(current);
          next.delete(memberKey(member.id));
          return next;
        });
      } catch (cause) {
        failures.push(cause instanceof ApiError ? cause.message : member.fullName);
      }
    }
    for (const contact of contacts.filter((contact) => selected.has(contactKey(contact.id)))) {
      try {
        await emergencyApi.restoreContact(contact.id);
        setContacts((current) => current.filter((item) => item.id !== contact.id));
        setSelected((current) => {
          const next = new Set(current);
          next.delete(contactKey(contact.id));
          return next;
        });
      } catch (cause) {
        failures.push(cause instanceof ApiError ? cause.message : (contact.contactName ?? 'Contact'));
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
    for (const member of members.filter((member) => selected.has(memberKey(member.id)))) {
      try {
        await familyApi.purgeMember(member.id);
        setMembers((current) => current.filter((item) => item.id !== member.id));
        setSelected((current) => {
          const next = new Set(current);
          next.delete(memberKey(member.id));
          return next;
        });
      } catch (cause) {
        failures.push(cause instanceof ApiError ? cause.message : member.fullName);
      }
    }
    for (const contact of contacts.filter((contact) => selected.has(contactKey(contact.id)))) {
      try {
        await emergencyApi.purgeContact(contact.id);
        setContacts((current) => current.filter((item) => item.id !== contact.id));
        setSelected((current) => {
          const next = new Set(current);
          next.delete(contactKey(contact.id));
          return next;
        });
      } catch (cause) {
        failures.push(cause instanceof ApiError ? cause.message : (contact.contactName ?? 'Contact'));
      }
    }
    if (failures.length > 0) setError(failures[0] ?? 'Could not delete every selected item');
    setBusyId(null);
  }

  return (
    <View style={styles.screen}>
      <SafeAreaView edges={['top']} style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
          <MaterialSymbol ios="chevron.left" android="arrow_back" size={22} color={stitchColors.onSurface} />
        </Pressable>
        <Text style={styles.title}>Restore from archive</Text>
      </SafeAreaView>
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? <ActivityIndicator color={stitchColors.primaryContainer} /> : null}
        {empty ? <Text style={styles.empty}>Nothing is archived.</Text> : null}
        <ArchiveBulkBar
          total={keys.length}
          selectedCount={selected.size}
          disabled={busyId != null}
          onToggleAll={toggleAll}
          onUnarchiveSelected={confirmUnarchiveSelected}
          onDeleteSelected={confirmDeleteSelected}
        />
        {members.length > 0 ? <Text style={styles.section}>Family members</Text> : null}
        {members.map((member) => (
          <View key={member.id} style={styles.card}>
            <View style={styles.titleRow}>
              <ArchiveCheck selected={selected.has(memberKey(member.id))} label={`Select ${singleName(member.fullName)}`} onPress={() => toggle(memberKey(member.id))} />
              <Text style={styles.name}>{singleName(member.fullName)}</Text>
            </View>
            <Text style={styles.role}>{relationshipText(member)}</Text>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" disabled={busyId != null} onPress={() => void unarchive(member)}>
                <Text style={styles.link}>{busyId === member.id ? 'Working...' : 'Unarchive'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busyId != null} onPress={() => confirmDeleteMember(member)}>
                <Text style={styles.delete}>Delete</Text>
              </Pressable>
            </View>
          </View>
        ))}
        {contacts.length > 0 ? <Text style={styles.section}>Emergency contacts</Text> : null}
        {contacts.map((contact) => (
          <View key={contact.id} style={styles.card}>
            <View style={styles.titleRow}>
              <ArchiveCheck selected={selected.has(contactKey(contact.id))} label={`Select ${singleName(contact.contactName ?? '') || 'Contact'}`} onPress={() => toggle(contactKey(contact.id))} />
              <Text style={styles.name}>{singleName(contact.contactName ?? '') || 'Contact'}</Text>
            </View>
            <Text style={styles.role}>{[contact.phone, contact.email].filter(Boolean).join(' • ') || 'Emergency contact'}</Text>
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" disabled={busyId != null} onPress={() => void unarchiveContact(contact)}>
                <Text style={styles.link}>{busyId === contact.id ? 'Working...' : 'Unarchive'}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busyId != null} onPress={() => confirmDeleteContact(contact)}>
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
  content: { paddingHorizontal: 20, paddingBottom: 32, gap: 12 },
  error: { fontFamily: stitchFontFamily, fontSize: 14, color: stitchColors.error },
  empty: { fontFamily: stitchFontFamily, fontSize: 15, color: stitchColors.onSurfaceVariant },
  section: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', color: stitchColors.onSurfaceVariant },
  card: {
    gap: 4,
    padding: 14,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { flex: 1, fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '600', color: stitchColors.onSurface },
  role: { fontFamily: stitchFontFamily, fontSize: 12, color: stitchColors.onSurfaceVariant },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 6 },
  link: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: stitchColors.secondary },
  delete: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: stitchColors.error },
});

function memberKey(id: string): string {
  return `member:${id}`;
}

function contactKey(id: string): string {
  return `contact:${id}`;
}
