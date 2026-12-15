import type { FamilyRole, RecordVisibility } from '@prisma/client';

/** Family member access level for Co-Admin / Full Access. Stored as a number on the profile. */
export const FULL_ACCESS = 4;

export type ShareGrant = { userId: string; canEdit: boolean };

/** Creating vault records stays with the owner, an admin, or a member granted Full Access. */
export function canManageVault(actor: { role: FamilyRole; accessLevel: number }): boolean {
  return actor.accessLevel === FULL_ACCESS || actor.role === 'OWNER' || actor.role === 'ADMIN';
}

/** The creator controls visibility, sharing, and deletion. A household role does not. */
export function canControlRecord(actorId: string, createdByUserId: string | null | undefined): boolean {
  return Boolean(createdByUserId && createdByUserId === actorId);
}

export function canViewRecord(input: {
  actorId: string;
  createdByUserId: string | null | undefined;
  visibility: RecordVisibility;
  sharedWithActor: boolean;
  legacyReleased: boolean;
  actorIsExecutor: boolean;
}): boolean {
  if (input.createdByUserId && input.createdByUserId === input.actorId) return true;
  if (input.visibility === 'HOUSEHOLD') return true;
  if (input.visibility === 'SHARED') return input.sharedWithActor;
  if (input.visibility === 'LEGACY') return input.legacyReleased && input.actorIsExecutor;
  return false;
}

export function canEditRecord(input: {
  actorId: string;
  createdByUserId: string | null | undefined;
  grantedEdit: boolean;
}): boolean {
  return canControlRecord(input.actorId, input.createdByUserId) || input.grantedEdit;
}

/** A household-wide share is the only visibility the older boolean represented. */
export function visibilityFromShareFlag(sharedWithFamily: boolean | undefined, explicit?: RecordVisibility): RecordVisibility {
  if (explicit) return explicit;
  return sharedWithFamily ? 'HOUSEHOLD' : 'PRIVATE';
}

export function sharesWithHousehold(visibility: RecordVisibility): boolean {
  return visibility === 'HOUSEHOLD';
}
