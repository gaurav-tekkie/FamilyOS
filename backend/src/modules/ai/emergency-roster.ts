import type { FamilySnapshot } from './family-snapshot.js';

export type RosterPerson = {
  id: string;
  memberId: string | null;
  name: string;
  phone: string | null;
  email: string | null;
};

export function emergencyRoster(
  contacts: FamilySnapshot['contacts'],
  members: FamilySnapshot['members'],
  archivedMemberIds: string[],
): RosterPerson[] {
  const optedOut = members.filter((member) => member.emergencyOptOut && !member.isDeleted);
  const optedOutIds = new Set(optedOut.map((member) => member.id));
  const optedOutNames = new Set(optedOut.map((member) => normalizeName(member.fullName)));
  const active = contacts.filter((contact) => !contact.isDeleted && !optedOutIds.has(contact.familyMemberId ?? '') && !optedOutNames.has(normalizeName(contact.contactName)));
  const archived = new Set(archivedMemberIds);
  const coveredIds = new Set(active.map((contact) => contact.familyMemberId).filter((id): id is string => Boolean(id)));
  const coveredNames = new Set(active.map((contact) => normalizeName(contact.contactName)).filter((name) => name.length > 0));
  const people: RosterPerson[] = active.map((contact) => ({
    id: contact.id,
    memberId: contact.familyMemberId,
    name: contact.contactName?.trim() || 'Emergency contact',
    phone: contact.phone,
    email: contact.email,
  }));
  for (const member of members) {
    if (member.isDeleted || member.emergencyOptOut) continue;
    if (archived.has(member.id) || coveredIds.has(member.id) || coveredNames.has(normalizeName(member.fullName))) continue;
    const listed = member.isEmergencyContact || member.isGuardian || member.relationship === 'PARENT' || (member.relationship === 'SPOUSE' && Boolean(member.mobile?.trim()));
    if (!listed) continue;
    people.push({
      id: member.id,
      memberId: member.id,
      name: member.fullName,
      phone: member.mobile,
      email: member.email,
    });
  }
  return people;
}

function normalizeName(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}
