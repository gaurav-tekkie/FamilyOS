import type { FamilySnapshot } from './family-snapshot.js';
import type { EmergencyBrief, EmergencyPerson, EmergencyPolicy } from './ai.types.js';

const FACT_PATTERNS = [
  { key: 'bloodGroup', pattern: /^(?:blood\s*group|blood\s*type)\s*[:\-]\s*(.+)$/i },
  { key: 'allergies', pattern: /^(?:allerg(?:y|ies))\s*[:\-]\s*(.+)$/i },
  { key: 'medications', pattern: /^(?:current\s+)?medications?\s*[:\-]\s*(.+)$/i },
  { key: 'conditions', pattern: /^(?:existing\s+)?(?:medical\s+)?conditions?\s*[:\-]\s*(.+)$/i },
  { key: 'homeAddress', pattern: /^(?:home\s+address|address)\s*[:\-]\s*(.+)$/i },
  { key: 'familyDoctor', pattern: /^(?:family\s+doctor|doctor)\s*[:\-]\s*(.+)$/i },
  { key: 'hospital', pattern: /^(?:nearby\s+hospital|hospital)\s*[:\-]\s*(.+)$/i },
  { key: 'ambulance', pattern: /^(?:ambulance(?:\s*(?:number|phone))?)\s*[:\-]\s*(.+)$/i },
] as const;

const POLICY_PATTERNS = [
  { key: 'policyNumber', pattern: /^(?:policy(?:\s*(?:number|no\.?|#)))\s*[:\-]\s*(.+)$/i },
  { key: 'company', pattern: /^(?:insurance\s+company|insurer)\s*[:\-]\s*(.+)$/i },
  { key: 'helpline', pattern: /^(?:helpline|insurance\s+helpline)\s*[:\-]\s*(.+)$/i },
] as const;

type FactKey = (typeof FACT_PATTERNS)[number]['key'];

export function buildEmergencyBrief(snapshot: FamilySnapshot): EmergencyBrief {
  const facts = new Map<FactKey, string>();
  const medicalTexts = [
    ...snapshot.assets
      .filter((asset) => asset.assetType === 'EMERGENCY_INFO' && asset.assetName === 'Family emergency profile')
      .map((asset) => asset.notes),
    ...snapshot.instructions
      .filter((instruction) => instruction.category === 'EMERGENCY')
      .map((instruction) => `${instruction.title}\n${instruction.instructionText}`),
  ];
  for (const text of medicalTexts) collectFacts(facts, text);

  const parents = snapshot.members.filter((member) => member.relationship === 'PARENT').map((member) => personFromMember(member, 'Parent', snapshot.contacts));
  const guardians = snapshot.members.filter((member) => member.isGuardian).map((member) => personFromMember(member, 'Guardian', snapshot.contacts));
  const children = snapshot.members.filter((member) => member.relationship === 'CHILD').map((member) => personFromMember(member, 'Child', snapshot.contacts));

  const doctors = uniquePeople([
    ...snapshot.contacts.filter((contact) => isDoctor(contact.contactName ?? '')).map((contact) => personFromContact(contact, 'Family doctor')),
    ...peopleFromFact(facts.get('familyDoctor'), 'Family doctor'),
  ]);
  const hospitals = uniquePeople([
    ...snapshot.contacts.filter((contact) => isHospital(contact.contactName ?? '')).map((contact) => personFromContact(contact, hospitalRole(contact.contactName ?? ''))),
    ...peopleFromFact(facts.get('hospital'), 'Nearby hospital'),
  ]);

  const policies = snapshot.assets
    .filter((asset) => asset.assetType === 'INSURANCE')
    .map((asset) => policyFromAsset(asset.assetName, asset.id, asset.institutionName, asset.notes, null));
  for (const document of snapshot.documents.filter((item) => item.documentType === 'INSURANCE')) {
    if (policies.some((policy) => policy.documentId === document.id || policy.name.toLowerCase() === document.fileName.toLowerCase())) continue;
    policies.push({ id: document.id, name: document.fileName, policyNumber: null, company: null, helpline: null, documentId: document.id });
  }
  const insuranceNotes = snapshot.instructions
    .filter((instruction) => instruction.category === 'INSURANCE')
    .map((instruction) => `${instruction.title}\n${instruction.instructionText}`)
    .join('\n');
  if (policies.length === 0 && insuranceNotes.trim()) {
    const parsed = policyFromAsset('Insurance', 'insurance-notes', null, insuranceNotes, null);
    if (parsed.policyNumber || parsed.company || parsed.helpline) policies.push(parsed);
  } else if (policies.length === 1 && insuranceNotes.trim()) {
    const extra = policyFromAsset(policies[0].name, policies[0].id, policies[0].company, insuranceNotes, policies[0].documentId);
    policies[0] = {
      ...policies[0],
      policyNumber: policies[0].policyNumber ?? extra.policyNumber,
      company: policies[0].company ?? extra.company,
      helpline: policies[0].helpline ?? extra.helpline,
    };
  }

  const namedAmbulance = snapshot.contacts.find((contact) => contact.phone && isAmbulanceName(contact.contactName ?? ''));
  const ambulance = namedAmbulance
    ? personFromContact(namedAmbulance, 'Ambulance')
    : hospitals.find((place) => place.phone && /ambulance/i.test(`${place.role} ${place.name}`))
      ?? hospitals.find((place) => place.phone);
  const ambulancePhone = facts.get('ambulance') ?? ambulance?.phone ?? null;
  const guardian = guardians.find((person) => person.phone) ?? parents.find((person) => person.phone);

  return {
    parents,
    guardians,
    doctors,
    hospitals,
    bloodGroup: facts.get('bloodGroup') ?? null,
    allergies: facts.get('allergies') ?? null,
    medications: facts.get('medications') ?? null,
    conditions: facts.get('conditions') ?? null,
    policies,
    medicalDocuments: snapshot.documents.filter((document) => document.documentType === 'MEDICAL').map((document) => ({ id: document.id, title: document.fileName })),
    insuranceDocuments: snapshot.documents.filter((document) => document.documentType === 'INSURANCE').map((document) => ({ id: document.id, title: document.fileName })),
    children,
    homeAddress: facts.get('homeAddress') ?? null,
    ambulancePhone,
    guardianPhone: guardian?.phone ?? null,
    guardianName: guardian?.name ?? null,
  };
}

function collectFacts(facts: Map<FactKey, string>, text: string | null | undefined) {
  for (const line of lines(text)) {
    for (const fact of FACT_PATTERNS) {
      const match = fact.pattern.exec(line);
      if (match?.[1]) appendFact(facts, fact.key, match[1]);
    }
  }
}

function policyFromAsset(name: string, id: string, company: string | null, notes: string | null, documentId: string | null): EmergencyPolicy {
  const found = new Map<string, string>();
  for (const line of lines(notes)) {
    for (const fact of POLICY_PATTERNS) {
      const match = fact.pattern.exec(line);
      if (match?.[1]) found.set(fact.key, clean(match[1]));
    }
  }
  const helpline = found.get('helpline') ?? null;
  return {
    id,
    name,
    policyNumber: found.get('policyNumber') ?? null,
    company: company?.trim() || found.get('company') || null,
    helpline,
    documentId,
  };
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
    detail: contact.email,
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
