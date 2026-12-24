import type { EmergencyContact } from '@/lib/emergency/api';
import type { FamilyMemberRecord } from '@/lib/family/types';

export type RosterMember = Pick<FamilyMemberRecord, 'id' | 'familyId' | 'fullName' | 'mobile' | 'email' | 'relationship' | 'isGuardian' | 'isEmergencyContact' | 'isDeleted'> & {
  emergencyOptOut?: boolean;
};

export function listedEmergencyContacts(contacts: EmergencyContact[], members: RosterMember[]): EmergencyContact[] {
  const optedOut = members.filter((member) => member.emergencyOptOut && !member.isDeleted);
  const optedOutIds = new Set(optedOut.map((member) => member.id));
  const optedOutNames = new Set(optedOut.map((member) => normalizeName(member.fullName)));
  const active = contacts.filter((contact) => !contact.isDeleted && !blankContact(contact) && !optedOutIds.has(contact.familyMemberId ?? '') && !optedOutNames.has(normalizeName(contact.contactName)));
  const archivedMemberIds = new Set(contacts.filter((contact) => contact.isDeleted && contact.familyMemberId).map((contact) => contact.familyMemberId as string));
  const coveredIds = new Set(active.map((contact) => contact.familyMemberId).filter((id): id is string => Boolean(id)));
  const coveredNames = new Set(active.map((contact) => normalizeName(contact.contactName)).filter((name) => name.length > 0));
  const extras = members
    .filter((member) => qualifies(member, archivedMemberIds, coveredIds, coveredNames))
    .map((member) => ({
      id: `member:${member.id}`,
      familyId: member.familyId,
      familyMemberId: member.id,
      contactName: member.fullName,
      phone: member.mobile,
      email: member.email,
      contactType: member.isGuardian || member.relationship === 'PARENT' ? 'PRIMARY' : 'OTHER',
      address: null,
      priorityOrder: null,
      isExternal: false,
      isDeleted: false,
    }));
  return [...active, ...extras];
}

function qualifies(member: RosterMember, archivedMemberIds: Set<string>, coveredIds: Set<string>, coveredNames: Set<string>): boolean {
  if (member.isDeleted || member.emergencyOptOut) return false;
  if (archivedMemberIds.has(member.id) || coveredIds.has(member.id) || coveredNames.has(normalizeName(member.fullName))) return false;
  if (member.isEmergencyContact || member.isGuardian || member.relationship === 'PARENT') return true;
  return member.relationship === 'SPOUSE' && Boolean(member.mobile?.trim());
}

function normalizeName(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function blankContact(contact: EmergencyContact): boolean {
  const name = normalizeName(contact.contactName);
  return !contact.phone?.trim() && (name.length === 0 || name === 'contact');
}
