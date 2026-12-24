import type { FamilyRole, RecordVisibility } from '@prisma/client';

/** Family member access level for Co-Admin / Full Access. Stored as a number on the profile. */
export const FULL_ACCESS = 4;

export type VaultRecordAccess = {
  actorId: string;
  createdByUserId: string | null | undefined;
  visibility: RecordVisibility;
  sharedWithActor: boolean;
  /** Named share with write permission. Viewing a named share is not enough. */
  sharedEditor?: boolean;
  /** Household Full Access or household Owner/Admin. HOUSEHOLD visibility is not enough. */
  householdEditor?: boolean;
  legacyReleased: boolean;
  actorIsExecutor: boolean;
  legacyGrant?: boolean;
};

/** Any active household member can create a record they will own. */
export function canCreateOwnDocument(isActiveHouseholdMember: boolean): boolean {
  return isActiveHouseholdMember;
}

/** Household-wide vault organization. This does not grant visibility or personal creation. */
export function canManageHouseholdVault(actor: { role: FamilyRole; accessLevel: number }): boolean {
  if (actor.role === 'VIEWER') return false;
  return actor.accessLevel === FULL_ACCESS || actor.role === 'OWNER' || actor.role === 'ADMIN';
}

/** @deprecated Use canManageHouseholdVault. Kept so existing call sites stay stable. */
export function canManageVault(actor: { role: FamilyRole; accessLevel: number }): boolean {
  return canManageHouseholdVault(actor);
}

function isOwner(actorId: string, createdByUserId: string | null | undefined): boolean {
  return Boolean(createdByUserId && createdByUserId === actorId);
}

/** The owner chose to share this record, either with named people or with the whole household. */
function sharedWithActor(input: VaultRecordAccess): boolean {
  if (input.visibility === 'HOUSEHOLD') return true;
  return input.visibility === 'SHARED' && input.sharedWithActor;
}

/** Vault list, details, download, search, Ask AI, and the emergency brief. */
export function canViewDocument(input: VaultRecordAccess): boolean {
  if (isOwner(input.actorId, input.createdByUserId)) return true;
  if (sharedWithActor(input)) return true;
  if (input.legacyGrant === true) return true;
  return false;
}

/** Upload, replace a file, and update details. Does not include visibility or deletion. */
export function canEditDocument(input: VaultRecordAccess): boolean {
  if (isOwner(input.actorId, input.createdByUserId)) return true;
  if (input.visibility === 'SHARED' && input.sharedWithActor && input.sharedEditor === true) return true;
  if (input.visibility === 'HOUSEHOLD' && input.householdEditor === true) return true;
  return false;
}

/** Share, unshare, and every other visibility change. */
export function canManageDocumentAccess(actorId: string, createdByUserId: string | null | undefined): boolean {
  return isOwner(actorId, createdByUserId);
}

/** Delete, archive, restore, and purge. */
export function canDeleteDocument(actorId: string, createdByUserId: string | null | undefined): boolean {
  return isOwner(actorId, createdByUserId);
}

/** A household-wide share is the only visibility the older boolean represented. */
export function visibilityFromShareFlag(sharedWithFamily: boolean | undefined, explicit?: RecordVisibility): RecordVisibility {
  if (explicit) return explicit;
  return sharedWithFamily ? 'HOUSEHOLD' : 'PRIVATE';
}

/** New records and visibility changes may use PRIVATE, SHARED, or HOUSEHOLD. */
export function writableVisibility(visibility: RecordVisibility): RecordVisibility {
  return visibility === 'LEGACY' ? 'PRIVATE' : visibility;
}

export function sharesWithHousehold(visibility: RecordVisibility): boolean {
  return visibility === 'HOUSEHOLD';
}

/** Visibility is required. A missing value is treated as private and never inferred from share booleans. */
export function storedVisibility(visibility: RecordVisibility | null | undefined): RecordVisibility {
  return visibility ?? 'PRIVATE';
}
