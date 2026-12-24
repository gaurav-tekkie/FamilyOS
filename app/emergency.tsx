import { useCallback, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ContactSheet, type ContactDraft } from '@/components/family/ContactSheet';
import { FlowHeader } from '@/components/stitch/FlowHeader';
import { MaterialSymbol } from '@/components/stitch/MaterialSymbol';
import { ScreenNotice } from '@/components/ui/ScreenNotice';
import { flow } from '@/constants/flow';
import { stitchColors, stitchFontFamily } from '@/constants/stitch';
import { emergencyBrief, type EmergencyBrief, type EmergencyMedicalProfile, type EmergencyPerson, type EmergencyPolicy } from '@/lib/ai/api';
import { openDocument, openVaultGroup } from '@/lib/ai/open-citation';
import { authErrorMessage } from '@/lib/auth/errors';
import { createContact, deleteContact, listContacts, updateContact, type EmergencyContact } from '@/lib/emergency/api';
import { shareLiveLocation } from '@/lib/emergency/location';
import { saveHouseholdEmergency, saveMedicalProfile, type MedicalProfileInput } from '@/lib/emergency/profile';
import { updateMember } from '@/lib/family/api';
import { storedPhone } from '@/lib/family/phonebook';
import { ambulanceServiceNumber, nationalEmergencyNumber } from '@/lib/phone/emergency';
import { nationalMobile } from '@/lib/phone/national';
import { dial, dialable } from '@/lib/phone/dial';
import { showAlert } from '@/lib/ui/alert';

const EMPTY = 'Not saved yet';

export default function EmergencyScreen() {
  const [brief, setBrief] = useState<EmergencyBrief | null>(null);
  const [contacts, setContacts] = useState<EmergencyContact[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [lost, setLost] = useState(false);
  const [homeAddress, setHomeAddress] = useState('');
  const [ambulancePhone, setAmbulancePhone] = useState('');
  const [editAddress, setEditAddress] = useState(false);
  const [editAmbulance, setEditAmbulance] = useState(false);
  const [editingMedicalId, setEditingMedicalId] = useState<string | null>(null);
  const [medicalDraft, setMedicalDraft] = useState<MedicalProfileInput>(emptyMedical());
  const [contactOpen, setContactOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<EmergencyContact | null>(null);
  const [contactBusy, setContactBusy] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [next, savedContacts] = await Promise.all([emergencyBrief(), listContacts().catch(() => [])]);
      setBrief(next);
      setContacts(savedContacts.filter((contact) => !contact.isDeleted));
      setHomeAddress(next.homeAddress ?? '');
      setAmbulancePhone(next.ambulancePhone ?? '');
      setEditAddress(false);
      setEditAmbulance(false);
      setEditingMedicalId(null);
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

  async function saveAddress() {
    setSaving(true);
    setNotice(null);
    try {
      await saveHouseholdEmergency({ homeAddress, ambulancePhone });
      setNotice('Home address saved.');
      setEditAddress(false);
      setBrief(await emergencyBrief());
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not save the home address'));
    } finally {
      setSaving(false);
    }
  }

  async function saveAmbulance() {
    const next = storedPhone(ambulancePhone);
    setSaving(true);
    setNotice(null);
    try {
      await saveHouseholdEmergency({ homeAddress, ambulancePhone: next });
      setAmbulancePhone(next);
      setNotice('Ambulance number saved.');
      setEditAmbulance(false);
      setBrief(await emergencyBrief());
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not save the ambulance number'));
    } finally {
      setSaving(false);
    }
  }

  async function saveMedical(memberId: string) {
    setSaving(true);
    setNotice(null);
    try {
      await saveMedicalProfile(memberId, medicalDraft);
      setNotice('Medical details saved.');
      setEditingMedicalId(null);
      setBrief(await emergencyBrief());
    } catch (cause) {
      setNotice(authErrorMessage(cause, 'Could not save medical details'));
    } finally {
      setSaving(false);
    }
  }

  async function saveContact(draft: ContactDraft) {
    setContactBusy(true);
    setContactError(null);
    try {
      const body = {
        contactName: draft.contactName,
        phone: draft.phone,
        email: draft.email || null,
        contactType: draft.contactType || 'OTHER',
        address: draft.address || null,
        isExternal: true,
      };
      const saved = editingContact && !editingContact.id.startsWith('member:')
        ? await updateContact(editingContact.id, body)
        : await createContact(body);
      setContacts((current) => [saved, ...current.filter((item) => item.id !== saved.id)]);
      setContactOpen(false);
      setEditingContact(null);
      setBrief(await emergencyBrief());
    } catch (cause) {
      setContactError(authErrorMessage(cause, 'Could not save this contact'));
    } finally {
      setContactBusy(false);
    }
  }

  function askRemove(contact: EmergencyContact) {
    showAlert('Remove emergency contact', `Remove ${contact.contactName ?? 'this contact'} from emergency contacts?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void deleteContact(contact.id)
            .then(async () => {
              setContacts((current) => current.filter((item) => item.id !== contact.id));
              setBrief(await emergencyBrief());
            })
            .catch((cause) => setNotice(authErrorMessage(cause, 'Could not remove this contact')));
        },
      },
    ]);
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

  const savedContacts = contacts.filter((contact) => !contact.isDeleted);
  const parents = withContactPhones(brief?.parents ?? [], savedContacts);
  const guardians = withContactPhones(brief?.guardians ?? [], savedContacts);
  const lostContacts = parents.filter((person) => dialable(person.phone)).length ? parents : guardians;
  const policies = visiblePolicies(brief);
  const medicalProfiles = brief?.medicalProfiles ?? [];
  const childProfiles = brief?.childProfiles ?? [];
  const emergencyNumber = nationalEmergencyNumber();
  const savedAmbulance = ambulancePhone.trim() || ambulanceServiceNumber();
  const ambulanceReady = Boolean(dialable(savedAmbulance));
  const documents = [...(brief?.medicalDocuments ?? []), ...(brief?.insuranceDocuments ?? [])];
  const addressSaved = homeAddress.trim().length > 0;
  const addressOpen = !addressSaved || editAddress;
  const ambulanceSaved = ambulancePhone.trim().length > 0;
  const ambulanceOpen = !ambulanceSaved || editAmbulance;

  return (
    <View style={styles.screen}>
      <FlowHeader fallback="/ask" />
      {loading && !brief ? (
        <View style={styles.loading}>
          <ActivityIndicator color={flow.teal} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <Text accessibilityRole="header" style={styles.pageTitle}>Emergency Mode</Text>
          <Text style={styles.pageDetail}>Keep the contacts, medical details, and quick actions your family may need in a hurry.</Text>
          {notice ? <Text style={styles.notice}>{notice}</Text> : null}

          <Section title="Emergency Contacts">
            {savedContacts.length === 0 ? (
              <>
                <Text style={styles.empty}>No emergency contacts added yet.</Text>
                <Pressable accessibilityRole="button" onPress={() => { setEditingContact(null); setContactOpen(true); }} style={styles.save}>
                  <Text style={styles.saveLabel}>Add emergency contact</Text>
                </Pressable>
              </>
            ) : savedContacts.map((contact) => (
              <View key={contact.id} style={styles.personBlock}>
                <View style={styles.person}>
                  <View style={styles.personCopy}>
                    <Text style={styles.personName}>{contact.contactName?.trim() || 'Emergency contact'}</Text>
                    <Text style={styles.personMeta}>{[contactLabel(contact.contactType), contact.phone, contact.address].filter(Boolean).join(' · ') || EMPTY}</Text>
                  </View>
                  {dialable(contact.phone) ? (
                    <Pressable accessibilityRole="link" accessibilityLabel={`Call ${contact.contactName ?? 'contact'}`} onPress={() => dial(contact.phone)} style={styles.call}>
                      <MaterialSymbol ios="phone.fill" android="call" size={14} color="#FFFFFF" />
                      <Text style={styles.callLabel}>Call</Text>
                    </Pressable>
                  ) : null}
                </View>
                <View style={styles.rowActions}>
                  <Link label="Edit" onPress={() => { setEditingContact(contact); setContactOpen(true); }} />
                  <Link label="Remove" onPress={() => askRemove(contact)} />
                </View>
              </View>
            ))}
            {savedContacts.length > 0 ? <Link label="Add emergency contact" onPress={() => { setEditingContact(null); setContactOpen(true); }} /> : null}
            <People label="Parents" people={parents} empty="No parent is saved in the family." onSavePhone={(person, phone) => savePhone(person, phone)} />
            <People label="Guardians" people={guardians} empty="No guardian is marked on a family member." onSavePhone={(person, phone) => savePhone(person, phone)} />
            <People label="Family doctor" people={brief?.doctors ?? []} empty="No family doctor is saved." />
            <People label="Nearby hospital" people={brief?.hospitals ?? []} empty="No hospital or ambulance contact is saved." />
            <Link label="Open family" onPress={() => router.push('/family')} />
          </Section>

          <Section title="Quick Actions">
            <View style={styles.actions}>
              <View style={styles.action}>
                <Pressable
                  accessibilityRole="button"
                  disabled={!ambulanceReady}
                  onPress={() => {
                    if (!dial(savedAmbulance)) setNotice('No ambulance number is available.');
                  }}
                  style={[styles.ambulanceButton, ambulanceReady && styles.actionReady, !ambulanceReady && styles.actionDisabled]}>
                  <Text style={[styles.actionLabel, ambulanceReady && styles.actionReadyLabel]}>Call Ambulance</Text>
                  <Text style={[styles.actionDetail, ambulanceReady && styles.actionReadyDetail]}>
                    {ambulanceSaved ? ambulancePhone : ambulanceReady ? `Ambulance ${savedAmbulance}` : 'No ambulance number is available'}
                  </Text>
                </Pressable>
                {ambulanceOpen ? (
                  <TextInput
                    accessibilityLabel="Ambulance number"
                    value={ambulancePhone}
                    onChangeText={setAmbulancePhone}
                    placeholder="Ambulance number"
                    placeholderTextColor={stitchColors.onSurfaceVariant}
                    keyboardType="phone-pad"
                    maxLength={20}
                    style={styles.input}
                  />
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  disabled={saving || (ambulanceOpen && !dialable(ambulancePhone))}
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
                detail={emergencyNumber ? `National emergency number ${emergencyNumber}` : 'No emergency number is configured'}
                disabled={!emergencyNumber}
                ready={Boolean(emergencyNumber)}
                onPress={() => {
                  if (!emergencyNumber || !dial(emergencyNumber)) setNotice('No emergency number is available.');
                }}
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
              <Action label="Open Insurance" detail="Insurance records in the vault" onPress={() => openVaultGroup('insurance')} />
            </View>
          </Section>

          <Section title="Medical Information">
            {medicalProfiles.length === 0 ? <Text style={styles.empty}>Not saved yet</Text> : medicalProfiles.map((profile) => (
              <MedicalCard
                key={profile.memberId}
                profile={profile}
                editing={editingMedicalId === profile.memberId}
                draft={medicalDraft}
                saving={saving}
                onEdit={() => {
                  setMedicalDraft(draftFrom(profile));
                  setEditingMedicalId(profile.memberId);
                }}
                onChange={setMedicalDraft}
                onSave={() => void saveMedical(profile.memberId)}
              />
            ))}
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
                <Fact label="Insurance type" value={policy.insuranceType} />
                <Fact label="Insurance company" value={policy.company} />
                <Fact label="Policy number" value={policy.policyNumber} />
                <Fact label="Helpline number" value={policy.helpline} action={dialable(policy.helpline) ? 'Call' : undefined} onAction={() => dial(policy.helpline)} />
                <Fact label="Expiry date" value={policy.expiryDate} />
                <Fact label="Policyholder" value={policy.policyholder} />
                <Fact label="Nominee" value={policy.nominee} />
                {!policy.policyNumber || !policy.helpline || !policy.company ? (
                  <Link label="Add policy details" onPress={() => openVaultGroup('insurance')} />
                ) : null}
              </View>
            ))}
            <Link label="Open insurance vault" onPress={() => openVaultGroup('insurance')} />
          </Section>

          <Section title="Important Documents">
            <Documents
              documents={documents}
              openingId={openingId}
              onOpen={(id) => void viewDocument(id)}
              empty="No important documents are saved."
            />
          </Section>

          <Section title="For Children">
            {childProfiles.length === 0 ? <Text style={styles.empty}>No child profiles are saved.</Text> : childProfiles.map((child) => (
              <View key={child.id} style={styles.block}>
                <Text style={styles.blockTitle}>{child.name}</Text>
                <People label="Guardian" people={child.guardians} empty="No parent or guardian is saved." />
                <Fact label="Blood group" value={child.medical?.bloodGroup} />
                <Fact label="Allergies" value={child.medical?.allergies} />
                <Fact label="School" value={child.medical?.school} />
                <Fact label="Emergency instructions" value={child.medical?.instructions} />
                {child.medical?.canEdit || !child.medical ? (
                  <Link
                    label={child.medical ? 'Edit child details' : 'Add child details'}
                    onPress={() => {
                      setMedicalDraft(draftFrom(child.medical ?? emptyProfile(child.id, child.name)));
                      setEditingMedicalId(child.id);
                    }}
                  />
                ) : null}
                {editingMedicalId === child.id ? (
                  <MedicalEditor draft={medicalDraft} saving={saving} onChange={setMedicalDraft} onSave={() => void saveMedical(child.id)} child />
                ) : null}
              </View>
            ))}
            {childProfiles.length > 0 ? (
              <>
                {addressOpen ? (
                  <Field label="Home address" value={homeAddress} onChangeText={setHomeAddress} />
                ) : (
                  <Fact label="Home address" value={homeAddress} />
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
              </>
            ) : null}
          </Section>
        </ScrollView>
      )}
      {error ? <ScreenNotice message={error} onDismiss={() => setError(null)} safe /> : null}
      <ContactSheet
        visible={contactOpen}
        editing={Boolean(editingContact)}
        initial={editingContact ? {
          contactName: editingContact.contactName ?? '',
          phone: editingContact.phone ?? '',
          email: editingContact.email ?? '',
          contactType: (editingContact.contactType as ContactDraft['contactType']) || 'OTHER',
          address: editingContact.address ?? '',
        } : null}
        busy={contactBusy}
        error={contactError}
        onClose={() => { setContactOpen(false); setEditingContact(null); setContactError(null); }}
        onSave={(draft) => void saveContact(draft)}
      />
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
            <Text style={styles.lostAddress}>{homeAddress.trim() || 'Home address is not saved'}</Text>
            <Pressable accessibilityRole="button" onPress={() => setLost(false)} style={styles.lostClose}>
              <Text style={styles.lostCloseLabel}>Close</Text>
            </Pressable>
          </SafeAreaView>
        </View>
      ) : null}
    </View>
  );
}

function MedicalCard({
  profile,
  editing,
  draft,
  saving,
  onEdit,
  onChange,
  onSave,
}: {
  profile: EmergencyMedicalProfile;
  editing: boolean;
  draft: MedicalProfileInput;
  saving: boolean;
  onEdit: () => void;
  onChange: (draft: MedicalProfileInput) => void;
  onSave: () => void;
}) {
  const saved = [profile.bloodGroup, profile.allergies, profile.medications, profile.conditions, profile.medicalNotes].some((value) => value?.trim());
  return (
    <View style={styles.block}>
      <Text style={styles.blockTitle}>{profile.isSelf ? `${profile.name} · You` : profile.name}</Text>
      {editing ? (
        <MedicalEditor draft={draft} saving={saving} onChange={onChange} onSave={onSave} />
      ) : (
        <>
          <Fact label="Blood group" value={profile.bloodGroup} />
          <Fact label="Allergies" value={profile.allergies} />
          <Fact label="Medical conditions" value={profile.conditions} />
          <Fact label="Current medications" value={profile.medications} />
          <Fact label="Medical notes" value={profile.medicalNotes} />
          {profile.canEdit ? <Link label={saved ? 'Edit' : 'Add medical details'} onPress={onEdit} /> : null}
        </>
      )}
    </View>
  );
}

function MedicalEditor({
  draft,
  saving,
  onChange,
  onSave,
  child = false,
}: {
  draft: MedicalProfileInput;
  saving: boolean;
  onChange: (draft: MedicalProfileInput) => void;
  onSave: () => void;
  child?: boolean;
}) {
  return (
    <>
      <Field label="Blood group" value={draft.bloodGroup} onChangeText={(bloodGroup) => onChange({ ...draft, bloodGroup })} />
      <Field label="Allergies" value={draft.allergies} onChangeText={(allergies) => onChange({ ...draft, allergies })} />
      <Field label="Current medications" value={draft.medications} onChangeText={(medications) => onChange({ ...draft, medications })} />
      <Field label="Medical conditions" value={draft.conditions} onChangeText={(conditions) => onChange({ ...draft, conditions })} />
      <Field label="Medical notes" value={draft.medicalNotes} onChangeText={(medicalNotes) => onChange({ ...draft, medicalNotes })} />
      {child ? <Field label="School" value={draft.school} onChangeText={(school) => onChange({ ...draft, school })} /> : null}
      {child ? <Field label="Emergency instructions" value={draft.instructions} onChangeText={(instructions) => onChange({ ...draft, instructions })} /> : null}
      <Pressable accessibilityRole="button" disabled={saving} onPress={onSave} style={styles.save}>
        <Text style={styles.saveLabel}>{saving ? 'Saving...' : 'Save medical details'}</Text>
      </Pressable>
    </>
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
              <Text style={styles.personMeta}>{[person.role, person.phone, person.detail].filter(Boolean).join(' · ') || person.role}</Text>
            </View>
            {dialable(person.phone) ? (
              <Pressable accessibilityRole="link" accessibilityLabel={`Call ${person.name}`} onPress={() => dial(person.phone)} style={styles.call}>
                <MaterialSymbol ios="phone.fill" android="call" size={14} color="#FFFFFF" />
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

function samePerson(left: string | null | undefined, right: string | null | undefined): boolean {
  const normalize = (value: string | null | undefined) => (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const a = normalize(left);
  const b = normalize(right);
  return a.length > 0 && a === b;
}

function contactLabel(type: string | null | undefined): string {
  if (type === 'PRIMARY') return 'Primary emergency contact';
  if (type === 'SECONDARY') return 'Secondary emergency contact';
  if (type === 'DOCTOR') return 'Family doctor';
  if (type === 'HOSPITAL') return 'Nearby hospital';
  return 'Emergency contact';
}

function emptyMedical(): MedicalProfileInput {
  return { bloodGroup: '', allergies: '', medications: '', conditions: '', medicalNotes: '', school: '', instructions: '' };
}

function emptyProfile(memberId: string, name: string): EmergencyMedicalProfile {
  return { memberId, name, isSelf: false, canEdit: true, bloodGroup: null, allergies: null, medications: null, conditions: null, medicalNotes: null, school: null, instructions: null };
}

function draftFrom(profile: EmergencyMedicalProfile): MedicalProfileInput {
  return {
    bloodGroup: profile.bloodGroup ?? '',
    allergies: profile.allergies ?? '',
    medications: profile.medications ?? '',
    conditions: profile.conditions ?? '',
    medicalNotes: profile.medicalNotes ?? '',
    school: profile.school ?? '',
    instructions: profile.instructions ?? '',
  };
}

function Link({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      <Text style={styles.link}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: flow.cream },
  pageTitle: { fontFamily: stitchFontFamily, fontSize: 30, lineHeight: 36, fontWeight: '700', color: flow.ink },
  pageDetail: { fontFamily: stitchFontFamily, fontSize: 15, lineHeight: 22, color: flow.muted },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  content: { padding: 20, gap: 16, paddingBottom: 40 },
  error: { fontFamily: stitchFontFamily, color: stitchColors.error },
  notice: { fontFamily: stitchFontFamily, color: flow.ink },
  section: { backgroundColor: flow.card, borderRadius: 20, borderWidth: 1, borderColor: flow.border, padding: 16, gap: 12 },
  sectionTitle: { fontFamily: stitchFontFamily, fontSize: 20, fontWeight: '700', color: flow.ink },
  subheading: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', letterSpacing: 0.4, textTransform: 'uppercase', color: flow.muted },
  block: { gap: 8 },
  blockTitle: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: flow.ink },
  personBlock: { gap: 6 },
  person: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowActions: { flexDirection: 'row', gap: 16 },
  field: { gap: 4 },
  input: {
    flex: 1,
    minHeight: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: flow.border,
    backgroundColor: flow.cream,
    paddingHorizontal: 12,
    fontFamily: stitchFontFamily,
    fontSize: 15,
    color: flow.ink,
  },
  save: { alignSelf: 'flex-start', borderRadius: 14, backgroundColor: flow.teal, paddingHorizontal: 16, paddingVertical: 10 },
  ambulanceButton: { borderRadius: 14, padding: 12, gap: 2 },
  saveLabel: { fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  personCopy: { flex: 1, minWidth: 0 },
  personName: { flex: 1, fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: flow.ink },
  personMeta: { fontFamily: stitchFontFamily, fontSize: 13, color: flow.muted },
  fact: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  factCopy: { flex: 1, gap: 2 },
  factLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '600', color: flow.muted },
  value: { fontFamily: stitchFontFamily, fontSize: 15, fontWeight: '600', color: flow.ink },
  missing: { color: flow.muted, fontWeight: '500' },
  empty: { fontFamily: stitchFontFamily, fontSize: 14, color: flow.muted },
  hint: { fontFamily: stitchFontFamily, fontSize: 12, lineHeight: 16, color: flow.muted },
  link: { fontFamily: stitchFontFamily, fontSize: 14, fontWeight: '700', color: flow.teal },
  call: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: flow.teal },
  callLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  view: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, backgroundColor: flow.tealSoft, borderWidth: 1, borderColor: flow.border },
  viewLabel: { fontFamily: stitchFontFamily, fontSize: 12, fontWeight: '700', color: flow.teal },
  actions: { gap: 8 },
  action: { padding: 14, borderRadius: 16, backgroundColor: flow.tealSoft, gap: 8 },
  actionPressed: { opacity: 0.9 },
  actionDisabled: { opacity: 0.55 },
  actionReady: { backgroundColor: stitchColors.error },
  actionLabel: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: flow.ink },
  actionDetail: { fontFamily: stitchFontFamily, fontSize: 13, color: flow.muted },
  actionReadyLabel: { color: stitchColors.onError },
  actionReadyDetail: { color: stitchColors.errorContainer },
  lostButton: { borderRadius: 14, backgroundColor: stitchColors.error, paddingVertical: 14, alignItems: 'center' },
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
  lostClose: { marginTop: 12, alignSelf: 'center', backgroundColor: stitchColors.onError, borderRadius: 999, paddingHorizontal: 28, paddingVertical: 12, minWidth: 140, alignItems: 'center' },
  lostCloseLabel: { fontFamily: stitchFontFamily, fontSize: 16, fontWeight: '700', color: stitchColors.error },
});
