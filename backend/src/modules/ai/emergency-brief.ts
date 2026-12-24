import type { FamilySnapshot } from './family-snapshot.js';
import type {
  EmergencyBrief,
  EmergencyChild,
  EmergencyContactCard,
  EmergencyMedicalProfile,
  EmergencyPerson,
  EmergencyPolicy,
} from './ai.types.js';

const MEDICAL_PROFILE_NAME = 'Medical profile';
const HOUSEHOLD_PROFILE_NAME = 'Family emergency profile';

const FACT_PATTERNS = [
  { key: 'bloodGroup', pattern: /^(?:blood\s*group|blood\s*type)\s*[:\-]\s*(.+)$/i },
  { key: 'allergies', pattern: /^(?:allerg(?:y|ies))\s*[:\-]\s*(.+)$/i },
  { key: 'medications', pattern: /^(?:current\s+)?medications?\s*[:\-]\s*(.+)$/i },
  { key: 'conditions', pattern: /^(?:existing\s+)?(?:medical\s+)?conditions?\s*[:\-]\s*(.+)$/i },
  { key: 'medicalNotes', pattern: /^(?:medical\s+notes|important\s+medical\s+notes)\s*[:\-]\s*(.+)$/i },
  { key: 'school', pattern: /^(?:school(?:\s+contact)?)\s*[:\-]\s*(.+)$/i },
  { key: 'instructions', pattern: /^(?:emergency\s+instructions|child\s+instructions)\s*[:\-]\s*(.+)$/i },
  { key: 'homeAddress', pattern: /^(?:home\s+address|address)\s*[:\-]\s*(.+)$/i },
  { key: 'familyDoctor', pattern: /^(?:family\s+doctor|doctor)\s*[:\-]\s*(.+)$/i },
  { key: 'hospital', pattern: /^(?:nearby\s+hospital|hospital)\s*[:\-]\s*(.+)$/i },
  { key: 'ambulance', pattern: /^(?:ambulance(?:\s*(?:number|phone))?)\s*[:\-]\s*(.+)$/i },
] as const;

const POLICY_PATTERNS = [
  { key: 'policyNumber', pattern: /^(?:policy(?:\s*(?:number|no\.?|#)))\s*[:\-]\s*(.+)$/i },
  { key: 'company', pattern: /^(?:insurance\s+company|insurer)\s*[:\-]\s*(.+)$/i },
  { key: 'helpline', pattern: /^(?:helpline|insurance\s+helpline|customer\s+care)\s*[:\-]\s*(.+)$/i },
] as const;

type FactKey = (typeof FACT_PATTERNS)[number]['key'];

export function buildEmergencyBrief(snapshot: FamilySnapshot, actorId: string): EmergencyBrief {
  const self = snapshot.members.find((member) => member.userId === actorId) ?? null;
  const householdFacts = householdFactsFrom(snapshot);
  const medicalProfiles = medicalProfilesFor(snapshot, actorId, self?.id ?? null);
  const selfMedical = medicalProfiles.find((profile) => profile.isSelf) ?? emptyMedical(self?.id ?? 'self', self?.fullName ?? 'You', true, true);

  const parents = snapshot.members.filter((member) => member.relationship === 'PARENT').map((member) => personFromMember(member, 'Parent', snapshot.contacts));
  const guardians = snapshot.members.filter((member) => member.isGuardian).map((member) => personFromMember(member, 'Guardian', snapshot.contacts));
  const children = snapshot.members.filter((member) => member.relationship === 'CHILD').map((member) => personFromMember(member, 'Child', snapshot.contacts));
  const contacts = contactCards(snapshot);
  const doctors = uniquePeople([
    ...snapshot.contacts.filter((contact) => isDoctorContact(contact)).map((contact) => personFromContact(contact, 'Family doctor')),
    ...peopleFromFact(householdFacts.get('familyDoctor'), 'Family doctor'),
  ]);
  const hospitals = uniquePeople([
    ...snapshot.contacts.filter((contact) => isHospitalContact(contact)).map((contact) => personFromContact(contact, hospitalRole(contact.contactName ?? ''))),
    ...peopleFromFact(householdFacts.get('hospital'), 'Nearby hospital'),
  ]);

  const policies = snapshot.assets
    .filter((asset) => asset.assetType === 'INSURANCE')
    .map((asset) => policyFromAsset(asset, snapshot, actorId));
  for (const document of snapshot.documents.filter((item) => item.documentType === 'INSURANCE' && !item.assetId)) {
    if (policies.some((policy) => policy.documentId === document.id || policy.name.toLowerCase() === document.fileName.toLowerCase())) continue;
    policies.push({
      id: document.id,
      name: document.fileName,
      insuranceType: 'Insurance document',
      policyNumber: null,
      company: null,
      helpline: null,
      expiryDate: null,
      policyholder: null,
      nominee: null,
      documentId: document.id,
      canEdit: false,
    });
  }

  const namedAmbulance = snapshot.contacts.find((contact) => contact.phone && (isHospitalContact(contact) || isAmbulanceName(contact.contactName ?? '')));
  const ambulance = namedAmbulance
    ? personFromContact(namedAmbulance, 'Ambulance')
    : hospitals.find((place) => place.phone && /ambulance/i.test(`${place.role} ${place.name}`))
      ?? hospitals.find((place) => place.phone);
  const ambulancePhone = householdFacts.get('ambulance') ?? ambulance?.phone ?? null;
  const guardian = guardians.find((person) => person.phone) ?? parents.find((person) => person.phone);
  const childProfiles: EmergencyChild[] = children.map((child) => ({
    id: child.id,
    name: child.name,
    phone: child.phone,
    guardians: [...parents, ...guardians].filter((person, index, list) => list.findIndex((item) => item.id === person.id) === index),
    medical: medicalProfiles.find((profile) => profile.memberId === child.id) ?? null,
  }));

  return {
    selfMemberId: self?.id ?? null,
    contacts,
    parents,
    guardians,
    doctors,
    hospitals,
    medicalProfiles: medicalProfiles.some((profile) => profile.isSelf) || !self
      ? (medicalProfiles.length ? medicalProfiles : [selfMedical])
      : [selfMedical, ...medicalProfiles],
    bloodGroup: selfMedical.bloodGroup,
    allergies: selfMedical.allergies,
    medications: selfMedical.medications,
    conditions: selfMedical.conditions,
    policies,
    medicalDocuments: snapshot.documents.filter((document) => document.documentType === 'MEDICAL').map((document) => ({ id: document.id, title: document.fileName })),
    insuranceDocuments: snapshot.documents.filter((document) => document.documentType === 'INSURANCE').map((document) => ({ id: document.id, title: document.fileName })),
    children,
    childProfiles,
    homeAddress: householdFacts.get('homeAddress') ?? null,
    ambulancePhone,
    guardianPhone: guardian?.phone ?? null,
    guardianName: guardian?.name ?? null,
  };
}

function householdFactsFrom(snapshot: FamilySnapshot): Map<FactKey, string> {
  const facts = new Map<FactKey, string>();
  for (const asset of snapshot.assets.filter((item) => item.assetType === 'EMERGENCY_INFO' && item.assetName === HOUSEHOLD_PROFILE_NAME)) {
    collectFacts(facts, asset.notes);
  }
  for (const instruction of snapshot.instructions.filter((item) => item.category === 'EMERGENCY')) {
    collectFacts(facts, `${instruction.title}\n${instruction.instructionText}`);
  }
  return facts;
}

function medicalProfilesFor(snapshot: FamilySnapshot, actorId: string, selfMemberId: string | null): EmergencyMedicalProfile[] {
  const profiles: EmergencyMedicalProfile[] = [];
  const seen = new Set<string>();
  for (const asset of snapshot.assets.filter((item) => item.assetType === 'EMERGENCY_INFO' && item.assetName === MEDICAL_PROFILE_NAME && item.ownerMemberId)) {
    const member = snapshot.members.find((item) => item.id === asset.ownerMemberId);
    if (!member || seen.has(member.id)) continue;
    seen.add(member.id);
    profiles.push(profileFromNotes(member.id, member.fullName, member.userId === actorId, asset.createdByUserId === actorId || member.userId === actorId, asset.notes));
  }
  if (selfMemberId && !seen.has(selfMemberId)) {
    const legacy = snapshot.assets.find((item) => item.assetType === 'EMERGENCY_INFO' && item.assetName === HOUSEHOLD_PROFILE_NAME && item.createdByUserId === actorId);
    const self = snapshot.members.find((item) => item.id === selfMemberId);
    if (self) {
      profiles.unshift(profileFromNotes(self.id, self.fullName, true, true, legacy?.notes ?? null));
    }
  }
  return profiles;
}

function profileFromNotes(memberId: string, name: string, isSelf: boolean, canEdit: boolean, notes: string | null): EmergencyMedicalProfile {
  const facts = new Map<FactKey, string>();
  collectFacts(facts, notes);
  return {
    memberId,
    name,
    isSelf,
    canEdit,
    bloodGroup: facts.get('bloodGroup') ?? null,
    allergies: facts.get('allergies') ?? null,
    medications: facts.get('medications') ?? null,
    conditions: facts.get('conditions') ?? null,
    medicalNotes: facts.get('medicalNotes') ?? null,
    school: facts.get('school') ?? null,
    instructions: facts.get('instructions') ?? null,
  };
}

function emptyMedical(memberId: string, name: string, isSelf: boolean, canEdit: boolean): EmergencyMedicalProfile {
  return {
    memberId,
    name,
    isSelf,
    canEdit,
    bloodGroup: null,
    allergies: null,
    medications: null,
    conditions: null,
    medicalNotes: null,
    school: null,
    instructions: null,
  };
}

function contactCards(snapshot: FamilySnapshot): EmergencyContactCard[] {
  return snapshot.contacts
    .filter((contact) => !contact.isDeleted)
    .map((contact) => ({
      id: contact.id,
      name: contact.contactName?.trim() || 'Emergency contact',
      contactType: contactTypeOf(contact),
      relationship: relationshipLabel(contactTypeOf(contact)),
      phone: contact.phone?.trim() || null,
      address: contact.address?.trim() || null,
      email: contact.email,
      familyMemberId: contact.familyMemberId,
    }));
}

function contactTypeOf(contact: FamilySnapshot['contacts'][number]): string {
  const saved = contact.contactType?.trim().toUpperCase();
  if (saved === 'PRIMARY' || saved === 'SECONDARY' || saved === 'DOCTOR' || saved === 'HOSPITAL' || saved === 'OTHER') return saved;
  if (isDoctor(contact.contactName ?? '')) return 'DOCTOR';
  if (isHospital(contact.contactName ?? '')) return 'HOSPITAL';
  if (contact.priorityOrder === 1) return 'PRIMARY';
  if (contact.priorityOrder === 2) return 'SECONDARY';
  return 'OTHER';
}

function isDoctorContact(contact: FamilySnapshot['contacts'][number]): boolean {
  const saved = contact.contactType?.trim().toUpperCase();
  if (saved === 'DOCTOR') return true;
  if (saved) return false;
  return isDoctor(contact.contactName ?? '');
}

function isHospitalContact(contact: FamilySnapshot['contacts'][number]): boolean {
  const saved = contact.contactType?.trim().toUpperCase();
  if (saved === 'HOSPITAL') return true;
  if (saved) return false;
  return isHospital(contact.contactName ?? '');
}

function relationshipLabel(type: string): string {
  if (type === 'PRIMARY') return 'Primary emergency contact';
  if (type === 'SECONDARY') return 'Secondary emergency contact';
  if (type === 'DOCTOR') return 'Family doctor';
  if (type === 'HOSPITAL') return 'Nearby hospital';
  return 'Emergency contact';
}

function policyFromAsset(asset: FamilySnapshot['assets'][number], snapshot: FamilySnapshot, actorId: string): EmergencyPolicy {
  const found = new Map<string, string>();
  for (const line of lines(asset.notes)) {
    for (const fact of POLICY_PATTERNS) {
      const match = fact.pattern.exec(line);
      if (match?.[1]) found.set(fact.key, clean(match[1]));
    }
  }
  const attached = snapshot.documents.find((document) => document.assetId === asset.id);
  const owner = snapshot.members.find((member) => member.id === asset.ownerMemberId);
  const nominee = (snapshot.nominees ?? []).find((item) => item.assetId === asset.id);
  const nomineeMember = nominee?.nomineeMemberId ? snapshot.members.find((member) => member.id === nominee.nomineeMemberId) : null;
  return {
    id: asset.id,
    name: asset.assetName,
    insuranceType: insuranceTypeLabel(asset.assetName),
    policyNumber: asset.policyNumber?.trim() || found.get('policyNumber') || null,
    company: asset.institutionName?.trim() || found.get('company') || null,
    helpline: asset.helpline?.trim() || found.get('helpline') || null,
    expiryDate: dateOnly(asset.renewalDate),
    policyholder: owner?.fullName ?? null,
    nominee: nominee?.nomineeName?.trim() || nomineeMember?.fullName || null,
    documentId: attached?.id ?? null,
    canEdit: asset.createdByUserId === actorId,
  };
}

function insuranceTypeLabel(name: string): string {
  if (/term/i.test(name)) return 'Term insurance';
  if (/home\s*loan|housing/i.test(name)) return 'Home loan insurance';
  if (/health|medical/i.test(name)) return 'Health insurance';
  return 'Insurance';
}

function dateOnly(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function collectFacts(facts: Map<FactKey, string>, text: string | null | undefined) {
  for (const line of lines(text)) {
    for (const fact of FACT_PATTERNS) {
      const match = fact.pattern.exec(line);
      if (match?.[1]) appendFact(facts, fact.key, match[1]);
    }
  }
}

function personFromMember(member: FamilySnapshot['members'][number], role: string, contacts: FamilySnapshot['contacts']): EmergencyPerson {
  const linked = contacts.find((contact) => contact.familyMemberId === member.id && contact.phone);
  const named = contacts.find((contact) => contact.phone && sameName(contact.contactName, member.fullName));
  return {
    id: member.id,
    name: member.fullName,
    role,
    phone: member.mobile?.trim() || linked?.phone?.trim() || named?.phone?.trim() || null,
    detail: member.email,
    canEditPhone: true,
    emergencyOptOut: member.emergencyOptOut,
  };
}

function sameName(left: string | null | undefined, right: string | null | undefined): boolean {
  const normalize = (value: string | null | undefined) => (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  const a = normalize(left);
  const b = normalize(right);
  return a.length > 0 && a === b;
}

function personFromContact(contact: FamilySnapshot['contacts'][number], role: string): EmergencyPerson {
  return {
    id: contact.id,
    name: contact.contactName?.trim() || role,
    role,
    phone: contact.phone?.trim() || null,
    detail: contact.address?.trim() || contact.email,
    canEditPhone: false,
  };
}

function peopleFromFact(value: string | undefined, role: string): EmergencyPerson[] {
  if (!value) return [];
  return value.split(' · ').map((entry, index) => {
    const parsed = splitPerson(entry);
    return { id: `${role}-${index}`, name: parsed.name, role, phone: parsed.phone, detail: null, canEditPhone: false };
  });
}

function uniquePeople(people: EmergencyPerson[]): EmergencyPerson[] {
  const seen = new Set<string>();
  return people.filter((person) => {
    const key = `${person.name.toLowerCase()}|${person.phone ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function splitPerson(value: string): { name: string; phone: string | null } {
  const phone = value.match(/(\+?\d[\d\s\-()]{7,}\d)/);
  const name = clean(value.replace(phone?.[0] ?? '', ''));
  return { name: name || clean(value), phone: phone?.[1]?.trim() ?? null };
}

function appendFact(facts: Map<FactKey, string>, key: FactKey, value: string) {
  const next = clean(value);
  if (!next) return;
  const current = facts.get(key);
  if (!current) facts.set(key, next);
  else if (!current.toLowerCase().includes(next.toLowerCase())) facts.set(key, `${current} · ${next}`);
}

function lines(text: string | null | undefined): string[] {
  return (text ?? '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

function clean(value: string): string {
  return value.replace(/^[,:\-\s]+|[,:\-\s]+$/g, '').trim();
}

function isDoctor(name: string): boolean {
  return /\b(dr\.?|doctor|physician|pediatrician)\b/i.test(name);
}

function isHospital(name: string): boolean {
  return /\b(hospital|clinic|ambulance|emergency room)\b/i.test(name);
}

function isAmbulanceName(name: string): boolean {
  return /\b(ambulance|ems)\b/i.test(name);
}

function hospitalRole(name: string): string {
  return /ambulance/i.test(name) ? 'Ambulance' : 'Nearby hospital';
}
