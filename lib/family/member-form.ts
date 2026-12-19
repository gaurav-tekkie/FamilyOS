import type { PickedFile } from '@/lib/documents/types';
import { singleName } from '@/lib/family/phonebook';
import { nationalMobile } from '@/lib/phone/national';
import type { FamilyMemberRecord, MemberInput, RelationshipType } from '@/lib/family/types';

export const RELATIONSHIP_LABELS = [
  'Parent',
  'Spouse',
  'Sibling',
  'Child / Son / Daughter',
  'Legal Guardian',
  'Trustee / Advisor',
  'Other',
] as const;

const RELATIONSHIP_ORDER = [
  'Parent',
  'Spouse',
  'Sibling',
  'Legal Guardian',
  'Child / Son / Daughter',
  'Trustee / Advisor',
] as const;

export const ACCESS_OPTIONS = [
  { value: 'Full Access / Co-Admin', detail: 'Can invite members and organize the household. Private records stay with their owners' },
  { value: 'Emergency Access Only', detail: 'Unlocks in contingency / protocol activation' },
  { value: 'Protected Minor', detail: 'Read-only access for assigned educational & health records' },
  { value: 'Designated Trustee', detail: 'External steward / protocol verification privileges' },
] as const;

export type MemberFormValues = {
  fullName: string;
  relationshipLabel: string;
  phone: string;
  email: string;
  dob: string;
  access: string;
  guardianId: string | null;
  executorId: string | null;
  photo: PickedFile | null;
};

export function emptyMemberForm(): MemberFormValues {
  return {
    fullName: '',
    relationshipLabel: RELATIONSHIP_LABELS[0],
    phone: '',
    email: '',
    dob: '',
    access: ACCESS_OPTIONS[0].value,
    guardianId: null,
    executorId: null,
    photo: null,
  };
}

export function memberToForm(member: FamilyMemberRecord): MemberFormValues {
  return {
    fullName: member.fullName,
    relationshipLabel: relationshipLabel(member),
    phone: member.mobile ?? '',
    email: member.email ?? '',
    dob: member.dateOfBirth ?? '',
    access: accessLabel(member),
    guardianId: null,
    executorId: null,
    photo: null,
  };
}

export function needsGuardian(values: Pick<MemberFormValues, 'relationshipLabel' | 'dob' | 'access'>): boolean {
  if (values.relationshipLabel === 'Legal Guardian') return false;
  if (values.access === 'Protected Minor') return true;
  if (/^\d{4}-\d{2}-\d{2}$/.test(values.dob)) return ageYears(values.dob) < 18;
  return relationshipFromLabel(values.relationshipLabel) === 'CHILD';
}

export function isMinorRecord(member: Pick<FamilyMemberRecord, 'relationship' | 'dateOfBirth'>): boolean {
  if (member.dateOfBirth && /^\d{4}-\d{2}-\d{2}$/.test(member.dateOfBirth)) return ageYears(member.dateOfBirth) < 18;
  return member.relationship === 'CHILD';
}

export function formToMember(values: MemberFormValues): MemberInput {
  const relationship = relationshipFromLabel(values.relationshipLabel);
  const input: MemberInput = {
    fullName: singleName(values.fullName.trim()),
    relationship,
    isExecutor: values.access === 'Designated Trustee' || values.relationshipLabel === 'Trustee / Advisor',
    isGuardian: values.relationshipLabel === 'Legal Guardian',
    isEmergencyContact: values.access === 'Emergency Access Only',
    accessLevel: accessLevel(values.access),
  };
  const phone = values.phone.trim();
  const email = values.email.trim();
  const dob = values.dob.trim();
  if (phone) input.mobile = nationalMobile(phone);
  if (email) input.email = email;
  if (/^\d{4}-\d{2}-\d{2}$/.test(dob)) input.dateOfBirth = dob;
  return input;
}

export function sortMembers(members: FamilyMemberRecord[]): FamilyMemberRecord[] {
  return [...members].sort((left, right) => memberRank(left) - memberRank(right) || left.fullName.localeCompare(right.fullName));
}

function memberRank(member: FamilyMemberRecord): number {
  if (member.isOwner) return -2;
  if (member.relationship === 'SELF') return -1;
  const rank = RELATIONSHIP_ORDER.indexOf(relationshipLabel(member) as (typeof RELATIONSHIP_ORDER)[number]);
  return rank === -1 ? RELATIONSHIP_ORDER.length : rank;
}

export function relationshipText(member: FamilyMemberRecord): string {
  if (member.relationship === 'SELF') {
    const parts = ['You'];
    if (member.isGuardian) parts.push('Legal Guardian');
    if (member.isExecutor) parts.push('Executor');
    return parts.join(' · ');
  }
  const label = relationshipLabel(member);
  return member.isExecutor && label !== 'Trustee / Advisor' ? `${label} · Executor` : label;
}

function relationshipLabel(member: FamilyMemberRecord): string {
  if (member.relationship === 'SELF') return 'You';
  if (member.isGuardian) return 'Legal Guardian';
  if (member.isExecutor && member.relationship === 'OTHER') return 'Trustee / Advisor';
  switch (member.relationship) {
    case 'SPOUSE':
      return 'Spouse';
    case 'CHILD':
      return 'Child / Son / Daughter';
    case 'PARENT':
      return 'Parent';
    case 'SIBLING':
      return 'Sibling';
    case 'SELF':
      return 'You';
    default:
      return 'Other';
  }
}

function relationshipFromLabel(label: string): RelationshipType {
  switch (label) {
    case 'Spouse':
      return 'SPOUSE';
    case 'Child / Son / Daughter':
      return 'CHILD';
    case 'Parent':
      return 'PARENT';
    case 'Sibling':
      return 'SIBLING';
    default:
      return 'OTHER';
  }
}

function accessLabel(member: FamilyMemberRecord): string {
  if (member.accessLevel >= 4) return 'Full Access / Co-Admin';
  if (member.accessLevel === 2) return 'Designated Trustee';
  if (member.accessLevel === 1 && member.relationship === 'CHILD') return 'Protected Minor';
  if (member.accessLevel === 1 || member.isEmergencyContact) return 'Emergency Access Only';
  if (member.isExecutor) return 'Designated Trustee';
  if (member.relationship === 'CHILD') return 'Protected Minor';
  return 'Full Access / Co-Admin';
}

function ageYears(isoDate: string): number {
  const [year, month, day] = isoDate.split('-').map(Number);
  const now = new Date();
  let years = now.getUTCFullYear() - year;
  const monthDelta = now.getUTCMonth() + 1 - month;
  if (monthDelta < 0 || (monthDelta === 0 && now.getUTCDate() < day)) years -= 1;
  return years;
}

function accessLevel(access: string): number {
  switch (access) {
    case 'Emergency Access Only':
    case 'Protected Minor':
      return 1;
    case 'Designated Trustee':
      return 2;
    default:
      return 4;
  }
}
