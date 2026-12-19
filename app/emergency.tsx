import { useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { ScreenNotice } from '@/components/ui/ScreenNotice';
import { stitchCard, stitchColors, stitchFontFamily, stitchOutline } from '@/constants/stitch';
import { emergencyBrief, type EmergencyBrief, type EmergencyPerson, type EmergencyPolicy } from '@/lib/ai/api';
import { openDocument, openVaultGroup } from '@/lib/ai/open-citation';
import { authErrorMessage } from '@/lib/auth/errors';
import { createContact, listContacts, updateContact, type EmergencyContact } from '@/lib/emergency/api';
import { listedEmergencyContacts, type RosterMember } from '@/lib/emergency/roster';
import { shareLiveLocation } from '@/lib/emergency/location';
import { saveEmergencyProfile, type EmergencyProfileInput } from '@/lib/emergency/profile';
import { updateMember } from '@/lib/family/api';
import { storedPhone } from '@/lib/family/phonebook';
import { nationalMobile } from '@/lib/phone/national';
import { dial, dialable } from '@/lib/phone/dial';

const EMPTY = 'Not saved yet';

export default function EmergencyScreen() {
  const [brief, setBrief] = useState<EmergencyBrief | null>(null);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [profile, setProfile] = useState<EmergencyProfileInput>({
    bloodGroup: '',
    allergies: '',
    medications: '',
    conditions: '',
    homeAddress: '',
    ambulancePhone: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lost, setLost] = useState(false);
  const [committed, setCommitted] = useState<EmergencyProfileInput>({
    bloodGroup: '',
    allergies: '',
    medications: '',
    conditions: '',
    homeAddress: '',
    ambulancePhone: '',
  });
  const [editMedical, setEditMedical] = useState(false);
  const [editAmbulance, setEditAmbulance] = useState(false);
  const [editAddress, setEditAddress] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [next, savedContacts] = await Promise.all([emergencyBrief(), listContacts().catch(() => [])]);
      setBrief(next);
      setContacts(savedContacts);
      const loaded = {
        bloodGroup: next.bloodGroup ?? '',
        allergies: next.allergies ?? '',
        medications: next.medications ?? '',
        conditions: next.conditions ?? '',
        homeAddress: next.homeAddress ?? '',
        ambulancePhone: next.ambulancePhone ?? '',
      };
      setProfile(loaded);
      setCommitted(loaded);
      setEditMedical(false);
      setEditAmbulance(false);
      setEditAddress(false);
    } catch (cause) {
      setError(authErrorMessage(cause, 'Could not load emergency records'));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    void load();
  }, [load]));

  async function shareLocation() {
    setNotice(null);
    setSharing(true);
    try {
      setNotice(await shareLiveLocation());
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not read this device location'));
    } finally {
      setSharing(false);
    }
  }

  async function saveProfile(next: EmergencyProfileInput = profile): Promise<boolean> {
    setSaving(true);
    setNotice(null);
    try {
      await saveEmergencyProfile(next);
      setProfile(next);
      setCommitted(next);
      setNotice('Emergency details saved.');
      const refreshed = await emergencyBrief();
      setBrief(refreshed);
      return true;
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not save these details'));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function saveMedical() {
    if (await saveProfile()) setEditMedical(false);
  }

  async function saveAmbulance() {
    const next = { ...profile, ambulancePhone: storedPhone(profile.ambulancePhone) };
    if (await saveProfile(next)) setEditAmbulance(false);
  }

  async function saveAddress() {
    if (await saveProfile()) setEditAddress(false);
  }

  async function savePhone(person: EmergencyPerson, phone: string) {
    setNotice(null);
    try {
      const phoneNumber = nationalMobile(phone);
      if (!phoneNumber) {
        setNotice('Enter a 10-digit mobile number, without the country code.');
        return;
      }
      await updateMember(person.id, { mobile: phoneNumber, isEmergencyContact: true });
      const match = contacts.find((contact) => !contact.isDeleted && (contact.familyMemberId === person.id || samePerson(contact.contactName, person.name)));
      if (match && !match.id.startsWith('member:')) {
        const updated = await updateContact(match.id, { phone: phoneNumber, contactName: person.name });
        setContacts((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      } else {
        const created = await createContact({
          contactName: person.name,
          phone: phoneNumber,
          familyMemberId: person.id,
          isExternal: false,
        });
        setContacts((current) => [created, ...current.filter((item) => item.id !== created.id)]);
      }
      dial(phoneNumber);
      setBrief((current) => current ? {
        ...current,
        parents: withPhone(current.parents, person.id, phone),
        guardians: withPhone(current.guardians, person.id, phone),
        children: withPhone(current.children, person.id, phone),
      } : current);
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not save this phone number'));
    }
  }

  async function viewDocument(id: string) {
    setOpeningId(id);
    setNotice(null);
    try {
      await openDocument(id);
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not open this document'));
    } finally {
      setOpeningId(null);
    }
  }

  const parents = withContactPhones(brief?.parents ?? [], contacts);
  const guardians = withContactPhones(brief?.guardians ?? [], contacts);
  const lostContacts = parents.filter((person) => dialable(person.phone)).length ? parents : guardians;
  const policies = visiblePolicies(brief);
  const ambulanceReady = Boolean(dialable(committed.ambulancePhone));
  const emergencyContact = primaryContact(listedEmergencyContacts(contacts, rosterMembers(brief)));
  const medicalSaved = [committed.bloodGroup, committed.allergies, committed.medications, committed.conditions].some((value) => value.trim());
  const medicalOpen = !medicalSaved || editMedical;
  const ambulanceSaved = committed.ambulancePhone.trim().length > 0;
  const ambulanceOpen = !ambulanceSaved || editAmbulance;
  const addressSaved = committed.homeAddress.trim().length > 0;
  const addressOpen = !addressSaved || editAddress;

  return (
    <View style={styles.screen}>
      <SafeAreaView edges={['top']} style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.back()} style={styles.back}>
          <MaterialSymbol ios="chevron.left" android="arrow_back" size={22} color={stitchColors.onSurface} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.kicker}>Family OS</Text>
          <Text accessibilityRole="header" style={styles.headerTitle}>Emergency Mode</Text>
        </View>
      </SafeAreaView>
      {loading && !brief ? (
        <View style={styles.loading}>
          <ActivityIndicator color={stitchColors.primaryContainer} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}

          <Section title="Emergency Contacts">
            <People label="Parents" people={parents} empty="No parent is saved in the family." onSavePhone={(person, phone) => savePhone(person, phone)} />
            <People label="Guardians" people={guardians} empty="No guardian is marked on a family member." onSavePhone={(person, phone) => savePhone(person, phone)} />
            <People label="Family doctor" people={brief?.doctors ?? []} empty="No family doctor is saved." />
            <People label="Nearby hospital" people={brief?.hospitals ?? []} empty="No hospital or ambulance contact is saved." />
            <Link label="Open family" onPress={() => router.push('/family')} />
          </Section>

          <Section title="Medical Information">
            {medicalOpen ? (
              <>
                <Field label="Blood group" value={profile.bloodGroup} onChangeText={(bloodGroup) => setProfile((current) => ({ ...current, bloodGroup }))} />
                <Field label="Allergies" value={profile.allergies} onChangeText={(allergies) => setProfile((current) => ({ ...current, allergies }))} />
                <Field label="Current medications" value={profile.medications} onChangeText={(medications) => setProfile((current) => ({ ...current, medications }))} />
                <Field label="Existing conditions" value={profile.conditions} onChangeText={(conditions) => setProfile((current) => ({ ...current, conditions }))} />
              </>
            ) : (
              <>
                <Fact label="Blood group" value={committed.bloodGroup} />
                <Fact label="Allergies" value={committed.allergies} />
                <Fact label="Current medications" value={committed.medications} />
                <Fact label="Existing conditions" value={committed.conditions} />
              </>
            )}
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => {
                if (!medicalOpen) {
                  setEditMedical(true);
                  return;
                }
                void saveMedical();
              }}
              style={styles.save}>
              <Text style={styles.saveLabel}>{saving ? 'Saving...' : medicalSaved ? 'Update details' : 'Save medical details'}</Text>
            </Pressable>
            <Documents
              documents={brief?.medicalDocuments ?? []}
              openingId={openingId}
              onOpen={(id) => void viewDocument(id)}
              empty="No medical documents are saved."
            />
            <Link label="Open medical documents" onPress={() => openVaultGroup('medical')} />
          </Section>

          <Section title="Insurance">
            {policies.length === 0 ? <Text style={styles.empty}>No insurance policy is saved.</Text> : policies.map((policy) => (
              <View key={policy.id} style={styles.block}>
                <View style={styles.person}>
                  <Text style={styles.blockTitle}>{policy.name}</Text>
                  {policy.documentId ? (
                    <Pressable accessibilityRole="button" onPress={() => void viewDocument(policy.documentId ?? policy.id)} style={styles.view}>
                      <Text style={styles.viewLabel}>{openingId === (policy.documentId ?? policy.id) ? 'Opening' : 'View'}</Text>
                    </Pressable>
                  ) : null}
                </View>
                <Fact label="Policy number" value={policy.policyNumber} />
                <Fact label="Insurance company" value={policy.company} />
                <Fact label="Helpline number" value={policy.helpline} action={dialable(policy.helpline) ? 'Call' : undefined} onAction={() => dial(policy.helpline)} />
              </View>
            ))}
            <Link label="Open insurance vault" onPress={() => openVaultGroup('insurance')} />
          </Section>

          <Section title="Quick Actions">
            <View style={styles.actions}>
              <View style={styles.action}>
                <Pressable accessibilityRole="button" disabled={!ambulanceReady} onPress={() => dial(committed.ambulancePhone)} style={[styles.ambulanceButton, ambulanceReady && styles.actionReady, !ambulanceReady && styles.actionDisabled]}>
                  <Text style={[styles.actionLabel, ambulanceReady && styles.actionReadyLabel]}>Call Ambulance</Text>
                  <Text style={[styles.actionDetail, ambulanceReady && styles.actionReadyDetail]}>
                    {ambulanceReady ? committed.ambulancePhone : 'Add the ambulance number to turn this on'}
                  </Text>
                </Pressable>
                {ambulanceOpen ? (
                  <TextInput
                    accessibilityLabel="Ambulance number"
                    value={profile.ambulancePhone}
                    onChangeText={(ambulancePhone) => setProfile((current) => ({ ...current, ambulancePhone }))}
                    placeholder="Ambulance number"
                    placeholderTextColor={stitchColors.onSurfaceVariant}
                    keyboardType="phone-pad"
                    maxLength={20}
                    style={styles.input}
                  />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={saving || (ambulanceOpen && !dialable(profile.ambulancePhone))}
                  onPress={() => {
                    if (!ambulanceOpen) {
                      setEditAmbulance(true);
                      return;
                    }
                    void saveAmbulance();
                  }}
                  style={styles.save}>
                  <Text style={styles.saveLabel}>{saving ? 'Saving...' : ambulanceSaved ? 'Update details' : 'Save ambulance number'}</Text>
                </Pressable>
              </View>
              <Action
                label="Call Emergency Number"
                detail={emergencyContact ? `${emergencyContact.contactName?.trim() || 'Emergency contact'} · ${emergencyContact.phone}` : 'No emergency contact is saved'}
                disabled={!dialable(emergencyContact?.phone)}
                onPress={() => dial(emergencyContact?.phone)}
              />
              <Action
                label="Call Guardian"
                detail={brief?.guardianName && brief.guardianPhone ? `${brief.guardianName} · ${brief.guardianPhone}` : 'No guardian or parent phone is saved'}
                disabled={!dialable(brief?.guardianPhone)}
                ready={Boolean(dialable(brief?.guardianPhone))}
                onPress={() => dial(brief?.guardianPhone)}
              />
              <Action
                label={sharing ? 'Finding location...' : 'Share Live Location'}
                detail={sharing ? 'Using the latest location on this device' : 'Send this device\'s current map link'}
                disabled={sharing}
                onPress={() => void shareLocation()}
              />
              <Action label="Open Medical Documents" detail="Medical records in the vault" onPress={() => openVaultGroup('medical')} />
            </View>
          </Section>

          <Section title="For Children">
            {(brief?.children.length ?? 0) === 0 ? <Text style={styles.empty}>No child is saved in the family.</Text> : (
              <Text style={styles.value}>{brief?.children.map((child) => child.name).join(', ')}</Text>
            )}
            <People
              label={parents.length ? 'Parent contact card' : 'Guardian contact card'}
              people={parents.length ? parents : (brief?.guardians ?? [])}
              empty="No parent or guardian is saved."
            />
            {addressOpen ? (
              <Field label="Home address" value={profile.homeAddress} onChangeText={(homeAddress) => setProfile((current) => ({ ...current, homeAddress }))} />
            ) : (
              <Fact label="Home address" value={committed.homeAddress} />
            )}
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => {
                if (!addressOpen) {
                  setEditAddress(true);
                  return;
                }
                void saveAddress();
              }}
              style={styles.save}>
              <Text style={styles.saveLabel}>{saving ? 'Saving...' : addressSaved ? 'Update details' : 'Save home address'}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => setLost(true)} style={styles.lostButton}>
              <Text style={styles.lostButtonLabel}>{"I'm Lost"}</Text>
            </Pressable>
          </Section>
        </ScrollView>
      )}
      {error ? <ScreenNotice message={error} onDismiss={() => setError(null)} safe /> : null}
      {lost ? (
        <View style={styles.lostOverlay}>
          <SafeAreaView style={styles.lostCard}>
            <Text style={styles.lostKicker}>{"I'm Lost"}</Text>
            <Text style={styles.lostTitle}>Please help me contact my family</Text>
            {lostContacts.length === 0 ? <Text style={styles.lostBody}>No parent or guardian phone is saved.</Text> : lostContacts.map((person) => (
              <View key={person.id} style={styles.lostPerson}>
                <Text style={styles.lostName}>{person.name}</Text>
                <Text style={styles.lostRole}>{person.role}</Text>
                <Text style={styles.lostPhone}>{person.phone ?? 'No phone saved'}</Text>
                {dialable(person.phone) ? (
                  <Pressable accessibilityRole="link" accessibilityLabel={`Call ${person.name}`} onPress={() => dial(person.phone)} style={styles.lostCall}>
                    <Text style={styles.lostCallLabel}>Call {person.name}</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
            <Text style={styles.lostAddressLabel}>Home address</Text>
            <Text style={styles.lostAddress}>{profile.homeAddress.trim() || 'Home address is not saved'}</Text>
            <Pressable accessibilityRole="button" onPress={() => setLost(false)} style={styles.lostClose}>
              <Text style={styles.lostCloseLabel}>Close</Text>
            </Pressable>
          </SafeAreaView>
        </View>
      ) : null}
    </View>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

function People({
  label,
  people,
  empty,
  onSavePhone,
}: {
  label: string;
  people: EmergencyPerson[];
  empty: string;
  onSavePhone?: (person: EmergencyPerson, phone: string) => Promise<void>;
}) {
  return (
    <View style={styles.block}>
      <Text style={styles.subheading}>{label}</Text>
      {people.length === 0 ? <Text style={styles.empty}>{empty}</Text> : people.map((person) => (
        <View key={person.id} style={styles.personBlock}>
          <View style={styles.person}>
            <View style={styles.personCopy}>
              <Text style={styles.personName}>{person.name}</Text>
              <Text style={styles.personMeta}>{[person.role, person.phone].filter(Boolean).join(' · ') || person.role}</Text>
            </View>
            {dialable(person.phone) ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`Call ${person.name}`} onPress={() => dial(person.phone)} style={styles.call}>
                <MaterialSymbol ios="phone.fill" android="call" size={14} color={stitchColors.onTertiary} />
                <Text style={styles.callLabel}>Call</Text>
              </Pressable>
            ) : null}
          </View>
          {!dialable(person.phone) && onSavePhone && person.canEditPhone !== false ? (
            <PhoneSaver onSave={(phone) => onSavePhone(person, phone)} />
          ) : null}
        </View>
      ))}
    </View>
  );
}

function PhoneSaver({ onSave }: { onSave: (phone: string) => Promise<void> }) {
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <View style={styles.phoneRow}>
      <TextInput
        accessibilityLabel="Phone number"
        value={phone}
        onChangeText={setPhone}
        placeholder="10-digit mobile number"
        placeholderTextColor={stitchColors.onSurfaceVariant}
        keyboardType="phone-pad"
        maxLength={16}
        style={styles.input}
      />
      <Pressable
        accessibilityRole="button"
        disabled={busy || !nationalMobile(phone)}
        onPress={() => {
          setBusy(true);
          void onSave(phone.trim()).finally(() => setBusy(false));
        }}
        style={styles.call}>
        <Text style={styles.callLabel}>{busy ? 'Saving' : 'Save'}</Text>
      </Pressable>
    </View>
  );
}

function Field({ label, value, onChangeText }: { label: string; value: string; onChangeText: (value: string) => void }) {
  return (
    <View style={styles.field}>
      <Text style={styles.factLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={`Add ${label.toLowerCase()}`}
        placeholderTextColor={stitchColors.onSurfaceVariant}
        style={styles.input}
      />
    </View>
  );
}

function Fact({ label, value, action, onAction }: { label: string; value?: string | null; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.fact}>
      <View style={styles.factCopy}>
        <Text style={styles.factLabel}>{label}</Text>
        <Text style={[styles.value, !value && styles.missing]}>{value?.trim() || EMPTY}</Text>
      </View>
      {action && onAction ? (
        <Pressable accessibilityRole="link" onPress={onAction} style={styles.call}>
          <Text style={styles.callLabel}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Documents({
  documents,
  openingId,
  onOpen,
  empty,
}: {
  documents: { id: string; title: string }[];
  openingId: string | null;
  onOpen: (id: string) => void;
  empty: string;
}) {
  if (documents.length === 0) return <Text style={styles.empty}>{empty}</Text>;
  return (
    <View style={styles.block}>
      {documents.map((document) => (
        <View key={document.id} style={styles.person}>
          <Text style={styles.personName}>{document.title}</Text>
          <Pressable accessibilityRole="button" onPress={() => onOpen(document.id)} style={styles.view}>
            <Text style={styles.viewLabel}>{openingId === document.id ? 'Opening' : 'View'}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

function Action({ label, detail, onPress, disabled, ready }: { label: string; detail: string; onPress: () => void; disabled?: boolean; ready?: boolean }) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.action, ready && styles.actionReady, disabled && styles.actionDisabled, pressed && !disabled && styles.actionPressed]}>
      <Text style={[styles.actionLabel, ready && styles.actionReadyLabel]}>{label}</Text>
      <Text style={[styles.actionDetail, ready && styles.actionReadyDetail]}>{detail}</Text>
    </Pressable>
  );
}

function visiblePolicies(brief: EmergencyBrief | null): (EmergencyPolicy & { documentId?: string | null })[] {
  const policies = brief?.policies ?? [];
  const documents = brief?.insuranceDocuments ?? [];
  const extras = documents
    .filter((document) => !policies.some((policy) => policy.id === document.id || policy.documentId === document.id || policy.name.toLowerCase() === document.title.toLowerCase()))
    .map((document) => ({ id: document.id, name: document.title, policyNumber: null, company: null, helpline: null, documentId: document.id }));
  return [...policies, ...extras];
}

function withPhone(people: EmergencyPerson[], id: string, phone: string): EmergencyPerson[] {
  return people.map((person) => person.id === id ? { ...person, phone } : person);
}

function withContactPhones(people: EmergencyPerson[], saved: { contactName: string | null; phone: string | null }[]): EmergencyPerson[] {
  return people.map((person) => {
    if (dialable(person.phone)) return person;
    const match = saved.find((contact) => dialable(contact.phone) && samePerson(contact.contactName, person.name));
    return match?.phone ? { ...person, phone: match.phone } : person;
  });
}

function rosterMembers(brief: EmergencyBrief | null): RosterMember[] {
  const people = [...(brief?.parents ?? []), ...(brief?.guardians ?? [])];
  const seen = new Set<string>();
  return people.filter((person) => {
    if (seen.has(person.id)) return false;
    seen.add(person.id);
    return true;
  }).map((person) => ({
    id: person.id,
    familyId: '',
    fullName: person.name,
    mobile: person.phone,
    email: person.detail,
    relationship: person.role === 'Parent' ? 'PARENT' : 'SPOUSE',
    isGuardian: person.role === 'Guardian',
    isEmergencyContact: !person.emergencyOptOut,
    emergencyOptOut: Boolean(person.emergencyOptOut),
    isDeleted: false,
  }));
}

function primaryContact(saved: EmergencyContact[]): EmergencyContact | null {
  return saved
    .filter((contact) => !contact.isDeleted && dialable(contact.phone))
    .sort((left, right) => (left.priorityOrder ?? Number.MAX_SAFE_INTEGER) - (right.priorityOrder ?? Number.MAX_SAFE_INTEGER))[0] ?? null;
}

function samePerson(left: string | null | undefined, right: string | null | undefined): boolean {
  const normalize = (value: string | null | undefined) => (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const a = normalize(left);
  const b = normalize(right);
  return a.length > 0 && a === b;
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Text style={styles.link}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: stitchColors.surface },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 8,
    backgroundColor: stitchColors.surface,
  },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerCopy: { flex: 1 },
  kicker: { fontFamily: stitchFontFamily, fontSize: 11, fontWeight: '700', color: stitchColors.secondary, letterSpacing: 0.4 },
  headerTitle: { fontFamily: stitchFontFamily, fontSize: 20, fontWeight: '700', color: stitchColors.onSurface },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 20, gap: 16, paddingBottom: 40 },
  error: { fontFamily: stitchFontFamily, color: stitchColors.error },
  notice: { fontFamily: stitchFontFamily, color: stitchColors.onSurface },
  section: { ...stitchCard, padding: 14, gap: 10 },
  sectionTitle: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: stitchColors.onSurface },
  subheading: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', color: stitchColors.onSurfaceVariant },
  block: { gap: 8 },
  blockTitle: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: stitchColors.onSurface },
  personBlock: { gap: 6 },
  person: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  field: { gap: 4 },
  input: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: stitchOutline(0.4),
    backgroundColor: stitchColors.surfaceContainerLowest,
    paddingHorizontal: 10,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    color: stitchColors.onSurface,
  },
  save: { alignSelf: 'flex-start', borderRadius: 999, backgroundColor: stitchColors.primaryContainer, paddingHorizontal: 14, paddingVertical: 8 },
  ambulanceButton: { borderRadius: 10, padding: 10, gap: 2 },
  saveLabel: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', color: stitchColors.onPrimary },
  personCopy: { flex: 1, minWidth: 0 },
  personName: { flex: 1, fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: stitchColors.onSurface },
  personMeta: { fontFamily: stitchFontFamily, fontSize: 13, color: stitchColors.onSurfaceVariant },
  fact: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  factCopy: { flex: 1, gap: 2 },
  factLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '600', color: stitchColors.onSurfaceVariant },
  value: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '600', color: stitchColors.onSurface },
  missing: { color: stitchColors.onSurfaceVariant, fontWeight: '500' },
  empty: { fontFamily: stitchFontFamily, fontSize: 14, color: stitchColors.onSurfaceVariant },
  hint: { fontFamily: stitchFontFamily, fontSize: 12, lineHeight: 16, color: stitchColors.onSurfaceVariant },
  link: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', color: stitchColors.secondary },
  call: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, backgroundColor: stitchColors.onTertiaryContainer },
  callLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: stitchColors.onTertiary },
  view: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: stitchColors.surfaceContainer, borderWidth: 1, borderColor: stitchOutline(0.3) },
  viewLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '600', color: stitchColors.onSurface },
  actions: { gap: 8 },
  action: { padding: 12, borderRadius: 12, backgroundColor: stitchColors.surfaceContainerLow, gap: 8 },
  actionPressed: { opacity: 0.9 },
  actionDisabled: { opacity: 0.55 },
  actionReady: { backgroundColor: stitchColors.error },
  actionLabel: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '700', color: stitchColors.onSurface },
  actionDetail: { fontFamily: stitchFontFamily, fontSize: 12, color: stitchColors.onSurfaceVariant },
  actionReadyLabel: { color: stitchColors.onError },
  actionReadyDetail: { color: stitchColors.errorContainer },
  lostButton: { borderRadius: 12, backgroundColor: stitchColors.error, paddingVertical: 12, alignItems: 'center' },
  lostButtonLabel: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: stitchColors.onError },
  lostOverlay: { ...StyleSheet.absoluteFill, backgroundColor: stitchColors.error, padding: 20, justifyContent: 'center' },
  lostCard: { gap: 12 },
  lostKicker: { fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '700', letterSpacing: 1, color: stitchColors.onError, textTransform: 'uppercase' },
  lostTitle: { fontFamily: stitchFontFamily, fontSize: 32, lineHeight: 38, fontWeight: '700', color: stitchColors.onError },
  lostBody: { fontFamily: stitchFontFamily, fontSize: 18, color: stitchColors.onError },
  lostPerson: { gap: 4, paddingVertical: 8 },
  lostName: { fontFamily: stitchFontFamily, fontSize: 28, fontWeight: '700', color: stitchColors.onError },
  lostRole: { fontFamily: stitchFontFamily, fontSize: 16, color: stitchColors.errorContainer },
  lostPhone: { fontFamily: stitchFontFamily, fontSize: 22, fontWeight: '600', color: stitchColors.onError },
  lostCall: { marginTop: 8, alignSelf: 'flex-start', backgroundColor: stitchColors.onError, borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  lostCallLabel: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: stitchColors.error },
  lostAddressLabel: { fontFamily: stitchFontFamily, fontSize: 13, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', color: stitchColors.errorContainer },
  lostAddress: { fontFamily: stitchFontFamily, fontSize: 22, lineHeight: 28, fontWeight: '600', color: stitchColors.onError },
  lostClose: { marginTop: 12, alignSelf: 'flex-start' },
  lostCloseLabel: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: stitchColors.onError },
});
