import type { FamilyRole } from '@prisma/client';
import { FULL_ACCESS } from '../vault/permissions.js';

/** Household administration. Document visibility stays in the vault helpers. */
export type MembershipActor = {
  role: FamilyRole;
  accessLevel: number;
};

/** Full Access is access level 4. An ADMIN membership is Full Access as well. VIEWER stays read-only. */
export function isFullAccess(actor: MembershipActor): boolean {
  if (actor.role === 'OWNER' || actor.role === 'VIEWER') return false;
  return actor.accessLevel === FULL_ACCESS || actor.role === 'ADMIN';
}

export function isViewer(actor: { role: FamilyRole }): boolean {
  return actor.role === 'VIEWER';
}

export function canWriteVaultRecords(actor: { role: FamilyRole }): boolean {
  return actor.role !== 'VIEWER';
}

export function canGrantMembershipRole(actorRole: FamilyRole, role: FamilyRole): boolean {
  if (role === 'OWNER' || role === 'ADMIN') return actorRole === 'OWNER';
  return true;
}

export function isStandardMember(actor: MembershipActor): boolean {
  return actor.role !== 'OWNER' && !isFullAccess(actor);
}

/** Household profile assets are managed by the Owner or Full Access, not by the original uploader. */
export function canManageHouseholdProfile(actor: MembershipActor): boolean {
  return actor.role === 'OWNER' || isFullAccess(actor);
}

export function canManageHousehold(actor: MembershipActor): boolean {
  return canManageHouseholdProfile(actor);
}

export function canInviteMembers(actor: MembershipActor): boolean {
  return canManageHousehold(actor);
}

export function canManageFamilyTree(actor: MembershipActor): boolean {
  return canManageHousehold(actor);
}

export function canTransferOwnership(actor: MembershipActor): boolean {
  return actor.role === 'OWNER';
}

export function canDeleteHousehold(actor: MembershipActor): boolean {
  return actor.role === 'OWNER';
}

export function canLeaveHousehold(actor: MembershipActor): boolean {
  return actor.role !== 'OWNER';
}

/** The person receiving ownership is already a Full Access adult with an account. */
export function canReceiveOwnership(actor: MembershipActor): boolean {
  return isFullAccess(actor);
}

/**
 * The Owner can remove anyone except the Owner.
 * Full Access can remove a Standard Member only.
 */
export function canRemoveMembers(actor: MembershipActor, target: MembershipActor): boolean {
  if (target.role === 'OWNER') return false;
  if (actor.role === 'OWNER') return true;
  return isFullAccess(actor) && isStandardMember(target);
}
