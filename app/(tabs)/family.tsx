import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useFonts } from 'expo-font';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';

import { AddMemberSheet } from '@/components/family/AddMemberSheet';
import { ContactSheet, type ContactDraft } from '@/components/family/ContactSheet';
import { pickPhonebookContact, singleName } from '@/lib/family/phonebook';
import { MOBILE_MESSAGE, nationalMobile, serviceNumber } from '@/lib/phone/national';
import { EmergencyContacts } from '@/components/family/EmergencyContacts';
import { FamilyCircle, type FamilyMember } from '@/components/family/FamilyCircle';
import { FamilyHero } from '@/components/family/FamilyHero';
import { InviteSheet } from '@/components/family/InviteSheet';
import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { StitchHeader } from '@/components/stitch/StitchHeader';
import { ScreenNotice } from '@/components/ui/ScreenNotice';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { authErrorMessage } from '@/lib/auth/errors';
import { showAlert } from '@/lib/ui/alert';
import { useAuth } from '@/lib/auth/session';
import { listedEmergencyContacts } from '@/lib/emergency/roster';
import * as emergencyApi from '@/lib/emergency/api';
import type { EmergencyContact } from '@/lib/emergency/api';
import * as familyApi from '@/lib/family/api';
import { leaveImpact, restorationExpiryText } from '@/lib/family/leave';
import { emptyMemberForm, formToMember, isMinorRecord, memberToForm, needsGuardian, relationshipText, sortMembers, type MemberFormValues } from '@/lib/family/member-form';
import { memberPhotoUri, uploadMemberPhoto } from '@/lib/family/photos';
import { useTabScroll } from '@/lib/navigation/tab-scroll';
import type { Family, FamilyInvitation, FamilyMemberRecord } from '@/lib/family/types';

export default function FamilyScreen() {
  useFonts({
    PlusJakartaSans: require('@/assets/fonts/PlusJakartaSans.ttf'),
  });

  const { user } = useAuth();
  const { create, member } = useLocalSearchParams<{ create?: string | string[]; member?: string | string[] }>();
  const createIntent = Array.isArray(create) ? create[0] : create;
  const memberIntent = Array.isArray(member) ? member[0] : member;
  const consumedCreate = useRef<string | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [records, setRecords] = useState<FamilyMemberRecord[]>([]);
  const [photoUris, setPhotoUris] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [familyName, setFamilyName] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<FamilyMemberRecord | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invitation, setInvitation] = useState<FamilyInvitation | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [cancellingInvite, setCancellingInvite] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; onUndo?: () => void } | null>(null);
  const [hidingMemberId, setHidingMemberId] = useState<string | null>(null);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [contactOpen, setContactOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<EmergencyContact | null>(null);
  const [pickedDraft, setPickedDraft] = useState<ContactDraft | null>(null);
  const [memberDraft, setMemberDraft] = useState<MemberFormValues | null>(null);
  const [joinToken, setJoinToken] = useState('');
  const [joinOpen, setJoinOpen] = useState(false);
  const requestId = useRef(0);
  const openedMemberIntent = useRef<string | null>(null);
  const pendingArchive = useRef<{ id: string } | null>(null);
  const archiveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { ref: scrollRef, onScroll } = useTabScroll('family');
  const { width } = useWindowDimensions();
  const stackManage = width < 700;

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setError(null);
    try {
      const [current, members, savedContacts] = await Promise.all([
        familyApi.currentFamily(),
        familyApi.listMembers(true),
        emergencyApi.listContacts(true),
      ]);
      if (id !== requestId.current) return;
      setFamily(current);
      setRecords(sortMembers(members));
      const impact = await leaveImpact().catch(() => null);
      if (id !== requestId.current) return;
      setIsOwner(impact?.role === 'OWNER');
      setContacts(savedContacts);
      setFamilyName(current.familyName);
      setMissing(false);
      setLoading(false);
      const photos = await displayPhotos(members);
      if (id !== requestId.current) return;
      setPhotoUris((currentPhotos) => ({ ...currentPhotos, ...photos }));
    } catch (cause) {
      if (familyApi.isMissingFamily(cause)) {
        setFamily(null);
        setIsOwner(false);
        setRecords([]);
        setPhotoUris({});
        setContacts([]);
        setMissing(true);
      } else {
        setError(message(cause, 'Could not load the family'));
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  useEffect(() => () => {
    if (archiveTimer.current) clearTimeout(archiveTimer.current);
    const pending = pendingArchive.current;
    pendingArchive.current = null;
    if (pending) void familyApi.deleteMember(pending.id);
  }, []);

  useEffect(() => {
    if (!toast || toast.onUndo) return;
    const timeout = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timeout);
  }, [toast]);

  useEffect(() => {
    if (!inviteOpen || !family) return;
    let active = true;
    void (async () => {
      setInviteError(null);
      try {
        const existing = await familyApi.listInvitations();
        const invitation = existing[0] ?? (await familyApi.createInvitation());
        if (active) setInvitation(invitation);
      } catch (cause) {
        if (active) setInviteError(message(cause, 'Could not create an invite link'));
      }
    })();
    return () => {
      active = false;
    };
  }, [inviteOpen, family]);

  function cancelInvite() {
    if (!invitation || cancellingInvite) return;
    showAlert('Cancel invite?', 'This link will stop working.', [
      { text: 'Keep invite', style: 'cancel' },
      {
        text: 'Cancel Invite',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setCancellingInvite(true);
            try {
              await familyApi.revokeInvitation(invitation.id);
              setInvitation(null);
              setInviteOpen(false);
              setToast({ message: 'Invite cancelled' });
            } catch (cause) {
              setInviteError(message(cause, 'Could not cancel the invite'));
            } finally {
              setCancellingInvite(false);
            }
          })();
        },
      },
    ]);
  }

  async function joinFamily(choice?: 'restore' | 'new') {
    const token = inviteToken(joinToken);
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const result = await familyApi.acceptInvitation(token, choice);
      if (result.restoration && !result.joined) {
        const expiry = restorationExpiryText(result.restoration.restoreUntil);
        showAlert(
          'We found a previous membership in this family.',
          `${expiry ? `${expiry}\n\n` : ''}Would you like to restore your previous membership?`,
          [
            { text: 'Join As New Member', onPress: () => void joinFamily('new') },
            { text: 'Restore Previous Membership', onPress: () => void joinFamily('restore') },
          ],
        );
        return;
      }
      setJoinToken('');
      setJoinOpen(false);
      setToast({ message: choice === 'restore' ? 'Your previous membership was restored' : 'You joined the family' });
      await load();
    } catch (cause) {
      setError(message(cause, 'Could not join with that token'));
    } finally {
      setBusy(false);
    }
  }

  async function pulse() {
    try {
      const updated = await familyApi.checkIn();
      setFamily(updated);
      setToast({ message: 'Check-in recorded' });
    } catch (cause) {
      setError(message(cause, 'Could not record the check-in'));
    }
  }

  async function saveContact(draft: ContactDraft, existingId: string | null = editingContact?.id ?? null): Promise<boolean> {
    const id = ++requestId.current;
    setBusy(true);
    setFormError(null);
    try {
      const place = draft.contactType === 'DOCTOR' || draft.contactType === 'HOSPITAL';
      const phone = nationalMobile(draft.phone) ?? (place ? serviceNumber(draft.phone) ?? draft.phone.replace(/\D/g, '') : null);
      if (!phone) {
        setFormError(place ? 'Enter a phone number for this contact' : MOBILE_MESSAGE);
        setBusy(false);
        return false;
      }
      const body = {
        contactName: singleName(draft.contactName),
        phone: phone || null,
        email: draft.email || null,
        contactType: draft.contactType || 'OTHER',
        address: draft.address || null,
        isExternal: true,
      };
      if (existingId?.startsWith('member:')) {
        const memberId = existingId.slice('member:'.length);
        const member = await familyApi.updateMember(memberId, {
          fullName: singleName(draft.contactName),
          mobile: phone,
          email: draft.email || null,
          isEmergencyContact: true,
        });
        setRecords((current) => current.map((item) => (item.id === member.id ? member : item)));
        setContactOpen(false);
        setEditingContact(null);
        setPickedDraft(null);
        setToast({ message: `${member.fullName} saved` });
        return true;
      }
      const saved = existingId
        ? await emergencyApi.updateContact(existingId, body)
        : await emergencyApi.createContact(body);
      const optedOut = records.find((member) => !member.isDeleted && member.emergencyOptOut && samePersonName(member.fullName, saved.contactName));
      if (optedOut) {
        const member = await familyApi.updateMember(optedOut.id, { isEmergencyContact: true });
        setRecords((current) => current.map((item) => (item.id === member.id ? member : item)));
      }
      if (requestId.current === id) requestId.current += 1;
      setContacts((current) => existingId ? current.map((item) => (item.id === saved.id ? saved : item)) : [saved, ...current.filter((item) => item.id !== saved.id)]);
      setContactOpen(false);
      setEditingContact(null);
      setPickedDraft(null);
      setToast({ message: `${saved.contactName ?? 'Contact'} saved` });
      return true;
    } catch (cause) {
      setFormError(message(cause, 'Could not save the contact'));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function removeContact(contact: EmergencyContact) {
    const member = familyMemberForContact(contact, records);
    try {
      if (member) {
        const updated = await familyApi.updateMember(member.id, { emergencyOptOut: true });
        setRecords((current) => current.map((item) => (item.id === updated.id ? updated : item)));
        const related = contacts.filter((item) => !item.isDeleted && !item.id.startsWith('member:') && (item.id === contact.id || item.familyMemberId === member.id || samePersonName(item.contactName, member.fullName)));
        for (const item of related) {
          await emergencyApi.deleteContact(item.id);
          await emergencyApi.purgeContact(item.id).catch(() => {});
        }
        if (related.length > 0) {
          const removed = new Set(related.map((item) => item.id));
          setContacts((current) => current.filter((item) => !removed.has(item.id)));
        }
        setToast({ message: `${singleName(member.fullName)} removed from emergency contacts` });
        return;
      }
      await emergencyApi.deleteContact(contact.id);
      setContacts((current) => current.map((item) => (item.id === contact.id ? { ...item, isDeleted: true } : item)));
      setToast({ message: `${contact.contactName ?? 'Contact'} archived` });
    } catch (cause) {
      setError(message(cause, member ? 'Could not remove the emergency contact' : 'Could not archive the contact'));
    }
  }

  async function chooseFromPhonebook() {
    setFormError(null);
    try {
      const picked = await pickPhonebookContact();
      if (!picked) return;
      if (!picked.phone) {
        setError('Could not read a phone number from that contact.');
        return;
      }
      setEditingContact(null);
      setPickedDraft(picked);
      const saved = await saveContact(picked, null);
      if (!saved) setContactOpen(true);
    } catch (cause) {
      setError(message(cause, 'Could not open the phonebook'));
    }
  }

  async function addMemberFromPhonebook() {
    setAddOpen(false);
    setFormError(null);
    await new Promise((resolve) => setTimeout(resolve, 400));
    try {
      const picked = await pickPhonebookContact();
      if (!picked) {
        setAddOpen(true);
        return;
      }
      setEditing(null);
      setMemberDraft({
        ...emptyMemberForm(),
        fullName: picked.contactName === 'Contact' ? '' : singleName(picked.contactName),
        phone: picked.phone,
        email: picked.email,
      });
      setAddOpen(true);
    } catch (cause) {
      setError(message(cause, 'Could not read that contact'));
      setAddOpen(true);
    }
  }

  async function createFamily() {
    setBusy(true);
    setError(null);
    try {
      const created = await familyApi.createFamily(familyName.trim());
      setFamily(created);
      setMissing(false);
      setToast({ message: `${created.familyName} is ready` });
    } catch (cause) {
      setError(message(cause, 'Could not create the family'));
    } finally {
      setBusy(false);
    }
  }

  async function renameFamily() {
    if (!familyName.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await familyApi.updateCurrentFamily(familyName.trim());
      setFamily(updated);
      setRenaming(false);
      setToast({ message: 'Family name updated' });
    } catch (cause) {
      setError(message(cause, 'Could not rename the family'));
    } finally {
      setBusy(false);
    }
  }

  async function saveMember(values: MemberFormValues) {
    if (values.phone.trim() && !nationalMobile(values.phone)) {
      setFormError(MOBILE_MESSAGE);
      return;
    }
    const id = ++requestId.current;
    setBusy(true);
    setFormError(null);
    try {
      const body = formToMember(values);
      const ownProfile = Boolean(editing && (editing.relationship === 'SELF' || (user && editing.userId === user.id)));
      if (ownProfile) {
        body.relationship = 'SELF';
        if (values.relationshipLabel !== 'Legal Guardian') body.isGuardian = editing?.isGuardian ?? body.isGuardian;
      }
      let saved = editing ? await familyApi.updateMember(editing.id, body) : await familyApi.createMember(body);
      if (values.photo) {
        try {
          const uploaded = await uploadMemberPhoto(saved.id, values.photo);
          saved = uploaded.member;
          setPhotoUris((current) => ({ ...current, [saved.id]: uploaded.previewUri }));
        } catch (cause) {
          setRecords((current) => sortMembers(editing ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved]));
          setAddOpen(false);
          setEditing(null);
          setError(message(cause, 'The member was saved, but the photo could not be uploaded'));
          return;
        }
      }
      if (values.executorId === 'self' && !saved.isExecutor) {
        saved = await familyApi.updateMember(saved.id, { isExecutor: true });
      } else if (values.executorId && values.executorId !== 'self') {
        try {
          const executor = await familyApi.updateMember(values.executorId, { isExecutor: true });
          setRecords((current) => sortMembers(current.map((item) => (item.id === executor.id ? { ...item, ...executor } : item))));
        } catch (cause) {
          setRecords((current) => sortMembers(editing ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved]));
          setAddOpen(false);
          setEditing(null);
          setError(message(cause, 'The member was saved, but the executor could not be appointed'));
          return;
        }
      }
      let guardianNotice: string | null = null;
      if (values.guardianId) {
        try {
          const guardian = await familyApi.updateMember(values.guardianId, { isGuardian: true });
          setRecords((current) => sortMembers(current.map((item) => (item.id === guardian.id ? { ...item, ...guardian } : item))));
          if (!guardian.userId) {
            guardianNotice = guardian.mobile
              ? `${guardian.fullName} is the guardian, but is not signed up. Register with ${guardian.mobile} before they can sign in.`
              : `${guardian.fullName} is the guardian, but has no mobile number, so there is no account to sign in.`;
          }
        } catch (cause) {
          setRecords((current) => sortMembers(editing ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved]));
          setAddOpen(false);
          setEditing(null);
          setError(message(cause, 'The member was saved, but the guardian could not be appointed'));
          return;
        }
      }
      if (id !== requestId.current) return;
      setRecords((current) => sortMembers(editing ? current.map((item) => (item.id === saved.id ? saved : item)) : [...current, saved]));
      if (guardianNotice) setError(guardianNotice);
      setToast({ message: guardianNotice ?? `${saved.fullName} ${editing ? 'updated' : 'added'}` });
      setAddOpen(false);
      setEditing(null);
      setMemberDraft(null);
    } catch (cause) {
      setFormError(message(cause, 'Could not save the member'));
    } finally {
      setBusy(false);
    }
  }

  async function commitArchive() {
    const pending = pendingArchive.current;
    if (!pending) return;
    pendingArchive.current = null;
    if (archiveTimer.current) clearTimeout(archiveTimer.current);
    archiveTimer.current = null;
    try {
      await familyApi.deleteMember(pending.id);
      setRecords((current) => current.map((item) => (item.id === pending.id ? { ...item, isDeleted: true } : item)));
    } catch (cause) {
      setError(message(cause, 'Could not archive the member'));
    } finally {
      setHidingMemberId((current) => (current === pending.id ? null : current));
    }
  }

  function archiveMember(member: FamilyMember) {
    setError(null);
    if (pendingArchive.current && pendingArchive.current.id !== member.id) void commitArchive();
    pendingArchive.current = { id: member.id };
    setHidingMemberId(member.id);
    if (archiveTimer.current) clearTimeout(archiveTimer.current);
    const undo = () => {
      if (pendingArchive.current?.id !== member.id) return;
      pendingArchive.current = null;
      if (archiveTimer.current) clearTimeout(archiveTimer.current);
      archiveTimer.current = null;
      setHidingMemberId((current) => (current === member.id ? null : current));
      setToast(null);
    };
    setToast({ message: `${member.name} archived`, onUndo: undo });
    archiveTimer.current = setTimeout(() => {
      setToast((current) => (current?.onUndo === undo ? null : current));
      void commitArchive();
    }, 5000);
  }

  useEffect(() => {
    if (createIntent !== 'executor') {
      consumedCreate.current = null;
      return;
    }
    if (!family || consumedCreate.current === 'executor') return;
    consumedCreate.current = 'executor';
    const timeout = setTimeout(() => {
      setEditing(null);
      setMemberDraft({ ...emptyMemberForm(), executorId: 'self' });
      setFormError(null);
      setAddOpen(true);
      router.setParams({ create: '' });
    }, 0);
    return () => clearTimeout(timeout);
  }, [createIntent, family]);

  useEffect(() => {
    if (!memberIntent) {
      openedMemberIntent.current = null;
      return;
    }
    if (!family || openedMemberIntent.current === memberIntent) return;
    const record = records.find((item) => item.id === memberIntent && !item.isDeleted);
    if (!record) return;
    const timeout = setTimeout(() => {
      openedMemberIntent.current = memberIntent;
      setEditing(record);
      setFormError(null);
      setAddOpen(true);
      router.setParams({ member: '' });
    }, 0);
    return () => clearTimeout(timeout);
  }, [memberIntent, family, records]);

  const formInitial = useMemo(() => {
    if (!editing) return memberDraft ?? undefined;
    const values = memberToForm(editing);
    if (needsGuardian(values)) {
      values.guardianId = records.find((member) => member.isGuardian && !member.isDeleted && member.id !== editing.id)?.id ?? null;
    }
    values.executorId = editing.isExecutor
      ? 'self'
      : records.find((member) => member.isExecutor && !member.isDeleted && member.id !== editing.id)?.id ?? null;
    return values;
  }, [editing, memberDraft, records]);
  const guardianChoices = useMemo(
    () => records
      .filter((member) => !member.isDeleted && member.id !== editing?.id && !isMinorRecord(member))
      .map((member) => ({ id: member.id, name: member.fullName })),
    [records, editing],
  );
  const contactDraft = useMemo(
    () => editingContact
      ? { contactName: editingContact.contactName ?? '', phone: editingContact.phone ?? '', email: editingContact.email ?? '', contactType: (editingContact.contactType as 'PRIMARY' | 'SECONDARY' | 'DOCTOR' | 'HOSPITAL' | 'OTHER' | undefined) ?? 'OTHER', address: editingContact.address ?? '' }
      : pickedDraft,
    [editingContact, pickedDraft],
  );

  const visibleRecords = sortMembers(records.filter((member) => !member.isDeleted && member.id !== hidingMemberId));
  const visibleContacts = listedEmergencyContacts(contacts, records);
  const hasArchived = records.some((member) => member.isDeleted) || contacts.some((contact) => contact.isDeleted);
  const toCircle = (member: FamilyMemberRecord): FamilyMember => ({
    id: member.id,
    name: singleName(member.fullName),
    uri: photoUris[member.id] ?? null,
    role: relationshipText(member),
    online: member.isVerified,
    canArchive: member.userId !== user?.id,
  });
  const circleMembers = visibleRecords.map(toCircle);
  function openMemberDetails(memberId: string) {
    const record = records.find((item) => item.id === memberId && !item.isDeleted);
    if (!record) return;
    setEditing(record);
    setFormError(null);
    setAddOpen(true);
  }
  const joinForm = joinOpen ? (
    <View style={styles.joinForm}>
      <Text style={styles.transferDetail}>Paste the Invite Link from the Owner or a Full Access member. A recent membership can be restored.</Text>
      <TextInput
        value={joinToken}
        onChangeText={setJoinToken}
        placeholder="Invite link or code"
        placeholderTextColor={stitchColors.outline}
        autoCapitalize="none"
        style={styles.setupInput}
      />
      <Pressable accessibilityRole="button" disabled={busy || !inviteToken(joinToken)} onPress={() => void joinFamily()} style={styles.setupButton}>
        <Text style={styles.setupButtonLabel}>{busy ? 'Joining...' : 'Continue'}</Text>
      </Pressable>
    </View>
  ) : null;

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <StitchHeader title="Family" />
      </View>
      <ScrollView ref={scrollRef} onScroll={onScroll} scrollEventThrottle={16} style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {loading ? <ActivityIndicator color={stitchColors.primaryContainer} /> : null}
        {missing ? (
          <View style={styles.setup}>
            <Text style={styles.setupTitle}>Name your family</Text>
            <Text style={styles.setupDetail}>This creates the household you own. You can add people after it exists, or join one with an Invite Link from that family.</Text>
            <TextInput
              value={joinToken}
              onChangeText={setJoinToken}
              placeholder="Invite link or code"
              placeholderTextColor={stitchColors.outline}
              autoCapitalize="none"
              style={styles.setupInput}
            />
            <Pressable accessibilityRole="button" disabled={busy || !inviteToken(joinToken)} onPress={() => void joinFamily()} style={styles.setupButton}>
              <Text style={styles.setupButtonLabel}>{busy ? 'Joining...' : 'Join with invite'}</Text>
            </Pressable>
            <TextInput
              value={familyName}
              onChangeText={setFamilyName}
              placeholder="Family name"
              placeholderTextColor={stitchColors.outline}
              style={styles.setupInput}
            />
            <Pressable accessibilityRole="button" disabled={busy || !familyName.trim()} onPress={() => void createFamily()} style={styles.setupButton}>
              <Text style={styles.setupButtonLabel}>{busy ? 'Creating...' : 'Create family'}</Text>
            </Pressable>
          </View>
        ) : null}
        {family ? (
          <>
            <FamilyHero
              familyName={family.familyName}
              memberCount={visibleRecords.length}
              executorCount={visibleRecords.filter((member) => member.isExecutor).length}
              faces={visibleRecords.slice(0, 5).map((member) => ({ id: member.id, name: singleName(member.fullName), uri: photoUris[member.id] ?? null }))}
              onRename={() => {
                setFamilyName(family.familyName);
                setRenaming(true);
              }}
              onPulse={() => void pulse()}
              onOpenMember={openMemberDetails}
            />
            {renaming ? (
              <View style={styles.rename}>
                <TextInput value={familyName} onChangeText={setFamilyName} style={styles.setupInput} />
                <Pressable accessibilityRole="button" onPress={() => void renameFamily()} style={styles.setupButton}>
                  <Text style={styles.setupButtonLabel}>Save name</Text>
                </Pressable>
              </View>
            ) : null}
            <View style={styles.manage}>
              <Text style={styles.manageTitle}>Manage Your Family</Text>
              <Text style={styles.manageDetail}>Keep your family circle, access, and responsibilities up to date.</Text>
              <View style={[styles.manageCards, stackManage && styles.manageCardsStacked]}>
                <Pressable accessibilityRole="button" onPress={() => setJoinOpen((open) => !open)} style={[styles.manageCard, styles.manageJoin, stackManage && styles.manageCardStacked]}>
                  <View style={styles.manageTop}>
                    <View style={[styles.manageIcon, styles.manageIconJoin]}>
                      <MaterialSymbol ios="link" android="link" size={18} color="#0B4D47" />
                    </View>
                    <MaterialSymbol ios="chevron.right" android="chevron_right" size={18} color="#8A8B86" />
                  </View>
                  <Text style={styles.manageCardTitle}>Join with an invite</Text>
                  <Text style={styles.manageCardDetail}>Paste an invite link to join the family.</Text>
                </Pressable>
                {stackManage ? joinForm : null}
                {isOwner ? (
                  <Pressable accessibilityRole="button" onPress={() => router.push('/leave-family?intent=transfer')} style={[styles.manageCard, styles.manageTransfer, stackManage && styles.manageCardStacked]}>
                    <View style={styles.manageTop}>
                      <View style={[styles.manageIcon, styles.manageIconTransfer]}>
                        <MaterialSymbol ios="arrow.left.arrow.right" android="swap_horiz" size={18} color="#C45C26" />
                      </View>
                      <MaterialSymbol ios="chevron.right" android="chevron_right" size={18} color="#8A8B86" />
                    </View>
                    <Text style={styles.manageCardTitle}>Transfer Ownership</Text>
                    <Text style={styles.manageCardDetail}>Choose an adult member to own this family.</Text>
                  </Pressable>
                ) : null}
                <Pressable accessibilityRole="button" onPress={() => { setEditing(null); setFormError(null); setAddOpen(true); }} style={[styles.manageCard, styles.manageAdd, stackManage && styles.manageCardStacked]}>
                  <View style={styles.manageTop}>
                    <View style={[styles.manageIcon, styles.manageIconAdd]}>
                      <MaterialSymbol ios="person.badge.plus" android="person_add" size={18} color="#0B4D47" />
                    </View>
                    <MaterialSymbol ios="chevron.right" android="chevron_right" size={18} color="#8A8B86" />
                  </View>
                  <Text style={styles.manageCardTitle}>Add Family Member</Text>
                  <Text style={styles.manageCardDetail}>Expand your family circle and permissions.</Text>
                </Pressable>
              </View>
              {stackManage ? null : joinForm}
              <Pressable accessibilityRole="button" onPress={() => setInviteOpen(true)} style={styles.invite}>
                <MaterialSymbol ios="link" android="link" size={16} color="#0B4D47" />
                <Text style={styles.inviteLabel}>Invite Link</Text>
              </Pressable>
            </View>
            <FamilyCircle
              members={circleMembers}
              onArchive={(member) => void archiveMember(member)}
              onEdit={(member) => openMemberDetails(member.id)}
            />
          </>
        ) : null}
        {family && hasArchived ? (
          <Pressable accessibilityRole="button" onPress={() => router.push('/restore-archive')} style={styles.restore}>
            <MaterialSymbol ios="arrow.uturn.backward" android="unarchive" size={18} color={stitchColors.secondary} />
            <Text style={styles.restoreLabel}>Restore from archive</Text>
          </Pressable>
        ) : null}
        {family ? (
          <EmergencyContacts
            contacts={visibleContacts}
            onAdd={() => { setEditingContact(null); setPickedDraft(null); setFormError(null); setContactOpen(true); }}
            onPickPhonebook={() => void chooseFromPhonebook()}
            onEdit={(contact) => { setEditingContact(contact); setFormError(null); setContactOpen(true); }}
            onRemove={(contact) => void removeContact(contact)}
            isFamilyMember={(contact) => Boolean(familyMemberForContact(contact, records))}
          />
        ) : null}
      </ScrollView>
      <AddMemberSheet
        visible={addOpen}
        initial={formInitial}
        guardians={guardianChoices}
        executors={guardianChoices}
        executorRequired={false}
        busy={busy}
        error={formError}
        memberId={editing?.id ?? null}
        existingPhotoUri={editing ? photoUris[editing.id] ?? null : null}
        hasSavedPhoto={Boolean(editing?.photoUrl)}
        onPhotoRemoved={(memberId) => {
          setPhotoUris((current) => {
            const next = { ...current };
            delete next[memberId];
            return next;
          });
          setRecords((current) => sortMembers(current.map((item) => (item.id === memberId ? { ...item, photoUrl: null } : item))));
          setEditing((current) => (current && current.id === memberId ? { ...current, photoUrl: null } : current));
        }}
        onClose={() => {
          setAddOpen(false);
          setEditing(null);
          setMemberDraft(null);
          setFormError(null);
        }}
        onPickPhonebook={() => void addMemberFromPhonebook()}
        onSave={(values) => void saveMember(values)}
      />
      <ContactSheet
        visible={contactOpen}
        editing={Boolean(editingContact)}
        initial={contactDraft}
        busy={busy}
        error={formError}
        onClose={() => { setContactOpen(false); setEditingContact(null); setPickedDraft(null); }}
        onSave={(draft) => void saveContact(draft)}
      />
      <InviteSheet
        visible={inviteOpen}
        familyName={family?.familyName ?? 'your family'}
        joinUrl={invitation?.joinUrl ?? null}
        expiresAt={invitation?.expiresAt ?? null}
        error={inviteError}
        cancelling={cancellingInvite}
        onCancel={invitation ? () => cancelInvite() : undefined}
        onClose={() => setInviteOpen(false)}
      />
      {error ? <ScreenNotice message={error} onDismiss={() => setError(null)} bottom={toast ? 88 : 24} /> : null}
      {toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText} numberOfLines={1}>{toast.message}</Text>
          {toast.onUndo ? (
            <Pressable accessibilityLabel="Undo" accessibilityRole="button" onPress={toast.onUndo}>
              <Text style={styles.undo}>Undo</Text>
            </Pressable>
          ) : (
            <Pressable accessibilityLabel="Dismiss" accessibilityRole="button" onPress={() => setToast(null)}>
              <MaterialSymbol ios="xmark" android="close" size={16} color="#94A3B8" />
            </Pressable>
          )}
        </View>
      ) : null}
    </View>
  );
}

async function displayPhotos(members: FamilyMemberRecord[]): Promise<Record<string, string>> {
  const entries = await Promise.all(members.filter((member) => member.photoUrl && !member.isDeleted).map(async (member) => {
    const uri = await memberPhotoUri(member).catch(() => null);
    return [member.id, uri] as const;
  }));
  return Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => Boolean(entry[1])));
}

function message(cause: unknown, fallback: string): string {
  return authErrorMessage(cause, fallback);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stitchColors.surface },
  header: { backgroundColor: stitchColors.surface, zIndex: 2 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32, gap: 18 },
  error: { fontFamily: stitchFontFamily, fontSize: 14, color: stitchColors.error },
  setup: {
    gap: 10,
    padding: 16,
    borderRadius: 12,
    backgroundColor: stitchColors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: stitchColors.surfaceContainerHighest,
  },
  setupTitle: { fontFamily: stitchFontFamily, fontSize: 22, fontWeight: '700', color: stitchColors.onSurface },
  setupDetail: { fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 20, color: stitchColors.onSurfaceVariant },
  setupInput: {
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: stitchColors.outlineVariant,
    backgroundColor: stitchColors.surface,
    paddingHorizontal: 14,
    fontFamily: stitchFontFamily,
    fontSize: 16,
    color: stitchColors.onSurface,
  },
  setupButton: {
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: stitchColors.primaryContainer,
  },
  setupButtonLabel: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: stitchColors.onPrimary },
  rename: { gap: 8 },
  joinForm: { width: '100%', gap: 8 },
  transferDetail: { fontFamily: stitchFontFamily, fontSize: 13, lineHeight: 18, color: stitchColors.onSurfaceVariant },
  manage: { gap: 8 },
  manageTitle: { fontFamily: stitchFontFamily, fontSize: 20, lineHeight: 26, fontWeight: '700', color: '#1B1C1A' },
  manageDetail: { fontFamily: stitchFontFamily, fontSize: 14, lineHeight: 20, color: '#5C534C' },
  manageCards: { flexDirection: 'row', gap: 10 },
  manageCardsStacked: { flexDirection: 'column' },
  manageCard: {
    flex: 1,
    minWidth: 0,
    gap: 8,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  manageCardStacked: { flexGrow: 0, flexShrink: 0, flexBasis: 'auto', width: '100%' },
  manageJoin: { backgroundColor: '#E5F3F0', borderColor: '#D5EBE4' },
  manageTransfer: { backgroundColor: '#FFF6F1', borderColor: '#F3D2C2' },
  manageAdd: { backgroundColor: '#F4FBF8', borderColor: '#D5EBE4' },
  manageTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  manageIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manageIconJoin: { backgroundColor: '#FFFFFF' },
  manageIconTransfer: { backgroundColor: '#FFFFFF' },
  manageIconAdd: { backgroundColor: '#FFFFFF' },
  manageCardTitle: { fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 20, fontWeight: '700', color: '#1B1C1A' },
  manageCardDetail: { fontFamily: stitchFontFamily, fontSize: 12, lineHeight: 16, color: '#5C534C' },
  invite: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#E5F3F0',
  },
  inviteLabel: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', color: '#0B4D47' },
  restore: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#E5F3F0',
  },
  restoreLabel: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: '#0B4D47' },
  toast: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: stitchColors.inverseSurface,
  },
  toastText: { flex: 1, fontFamily: stitchFontFamily, fontSize: 14, color: stitchColors.surface },
  undo: { fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '800', color: stitchColors.secondaryFixed },
});

function inviteToken(value: string): string {
  const trimmed = value.trim();
  const fromLink = trimmed.match(/(?:^|\/)join\/([^/?#\s]+)/i);
  return (fromLink?.[1] ?? trimmed).trim();
}

function familyMemberForContact(contact: EmergencyContact, members: FamilyMemberRecord[]): FamilyMemberRecord | undefined {
  if (contact.familyMemberId) return members.find((member) => member.id === contact.familyMemberId && !member.isDeleted);
  if (contact.id.startsWith('member:')) return members.find((member) => member.id === contact.id.slice('member:'.length) && !member.isDeleted);
  return members.find((member) => !member.isDeleted && samePersonName(member.fullName, contact.contactName));
}

function samePersonName(left: string | null | undefined, right: string | null | undefined): boolean {
  const normalize = (value: string | null | undefined) => singleName(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const a = normalize(left);
  const b = normalize(right);
  return a.length > 0 && a === b;
}
