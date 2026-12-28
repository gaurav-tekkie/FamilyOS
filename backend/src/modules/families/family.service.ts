import { Prisma, type Family, type FamilyMembership, type FamilyRole } from '@prisma/client';
import { AppError } from '../../utils/app-error.js';
import { phoneKey } from '../../utils/phone.js';
import type { UserRepository } from '../auth/user.repository.js';
import type {
  CreateFamilyInput,
  CreateMembershipInput,
  FamilyMembershipResponse,
  FamilyResponse,
  UpdateFamilyInput,
  UpdateMembershipInput,
} from './families.types.js';
import { activeLegacyGrants } from '../legacy/legacy-access.js';
import { recordOwnerCheckIn } from '../legacy/legacy-release.service.js';
import { recordActivity } from '../notifications/activity.js';
import { canManageVault } from '../vault/permissions.js';
import { canGrantMembershipRole, canInviteMembers, canManageHouseholdProfile, canReceiveOwnership, canRemoveMembers, canWriteVaultRecords, type MembershipActor } from './member-permissions.js';
import type { FamilyRepository } from './family.repository.js';

export type VaultScope = {
  canManageVault: boolean;
  canWriteRecords: boolean;
  householdOwner: boolean;
  memberIds: Set<string>;
  legacyReleased: boolean;
  actorIsExecutor: boolean;
  documentShares: Set<string>;
  assetShares: Set<string>;
  documentEditors: Set<string>;
  assetEditors: Set<string>;
  legacyDocumentIds: Set<string>;
  legacyAssetIds: Set<string>;
  legacyNoteIds: Set<string>;
};

export class FamilyService {
  constructor(
    private readonly families: FamilyRepository,
    private readonly users: UserRepository,
  ) {}

  authorizeMember(familyId: string, actorId: string): Promise<FamilyMembership> {
    return this.requireMembership(familyId, actorId);
  }

  authorizeManager(familyId: string, actorId: string): Promise<FamilyMembership> {
    return this.requireManager(familyId, actorId);
  }

  /** Family photo, name, instructions, emergency contacts, readiness, and household settings. */
  authorizeHouseholdProfile(familyId: string, actorId: string): Promise<FamilyMembership> {
    return this.requireHouseholdProfile(familyId, actorId);
  }

  async membershipStanding(familyId: string, userId: string): Promise<MembershipActor & { membership: FamilyMembership }> {
    const membership = await this.requireMembership(familyId, userId);
    const members = await this.families.listActiveMembers(familyId);
    const accessLevel = members
      .filter((member) => member.userId === userId)
      .reduce((highest, member) => Math.max(highest, member.accessLevel), 0);
    return { role: membership.role, accessLevel, membership };
  }

  /** Owner, household admin, or a member granted Co-Admin / Full Access. */
  async authorizeVault(familyId: string, actorId: string): Promise<FamilyMembership> {
    const membership = await this.requireMembership(familyId, actorId);
    const scope = await this.vaultScope(familyId, actorId, membership);
    if (!scope.canManageVault) throw new AppError(403, 'Forbidden', 'Owner or admin access is required');
    return membership;
  }

  async vaultScope(familyId: string, actorId: string, membership?: FamilyMembership): Promise<VaultScope> {
    const row = membership ?? await this.requireMembership(familyId, actorId);
    const [members, legacyReleased, documentShares, assetShares, legacyGrants] = await Promise.all([
      this.families.listActiveMembers(familyId),
      this.families.legacyReleased(familyId),
      this.families.actorDocumentShares(familyId, actorId),
      this.families.actorAssetShares(familyId, actorId),
      activeLegacyGrants(actorId, familyId),
    ]);
    const mine = members.filter((member) => member.userId === actorId);
    const accessLevel = mine.reduce((highest, member) => Math.max(highest, member.accessLevel), 0);
    return {
      canManageVault: canManageVault({ role: row.role, accessLevel }),
      canWriteRecords: canWriteVaultRecords(row),
      householdOwner: row.role === 'OWNER',
      memberIds: new Set(mine.map((member) => member.id)),
      legacyReleased,
      actorIsExecutor: mine.some((member) => member.isExecutor),
      documentShares: new Set(documentShares.map((share) => share.documentId)),
      assetShares: new Set(assetShares.map((share) => share.assetId)),
      documentEditors: new Set(documentShares.filter((share) => share.canEdit).map((share) => share.documentId)),
      assetEditors: new Set(assetShares.filter((share) => share.canEdit).map((share) => share.assetId)),
      legacyDocumentIds: legacyGrants.documents,
      legacyAssetIds: legacyGrants.assets,
      legacyNoteIds: legacyGrants.notes,
    };
  }

  async currentFamily(actorId: string): Promise<FamilyResponse> {
    return toFamily((await this.requirePrimary(actorId)).family);
  }

  async updateCurrentFamily(actorId: string, input: UpdateFamilyInput): Promise<FamilyResponse> {
    const membership = await this.requirePrimary(actorId);
    return this.updateFamily(membership.familyId, actorId, input);
  }

  async listFamilies(actorId: string): Promise<FamilyResponse[]> {
    const families = await this.families.listForUser(actorId);
    return families.map(toFamily);
  }

  async createFamily(actorId: string, input: CreateFamilyInput): Promise<FamilyResponse> {
    const existing = await this.families.findPrimaryMembership(actorId);
    if (existing) return toFamily(existing.family);
    const family = await this.families.createWithOwner(input.familyName.trim(), actorId, input.inactivityThresholdDays);
    return toFamily(family);
  }

  async prepareHousehold(userId: string): Promise<void> {
    await this.claimLinkedHouseholds(userId);
    const existing = await this.families.findPrimaryMembership(userId);
    if (existing) return;
    const user = await this.users.findActiveById(userId);
    if (!user) return;
    const family = await this.families.createWithOwner(`${user.fullName.trim()}'s family`, userId);
    await this.families.createOwnerProfile({
      familyId: family.id,
      userId,
      fullName: user.fullName.trim(),
      mobile: user.mobile,
      email: user.email,
    });
  }

  async checkIn(familyId: string, actorId: string): Promise<FamilyResponse> {
    await this.requireMembership(familyId, actorId);
    try {
      const family = toFamily(await this.families.checkIn(familyId));
      await recordOwnerCheckIn(familyId, actorId);
      await recordActivity({
        familyId,
        actorId,
        title: 'Family check-in',
        message: 'A family check-in was recorded.',
        notificationType: 'SYSTEM',
        relatedEntityType: 'family',
        relatedEntityId: familyId,
      });
      return family;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new AppError(404, 'Not Found', 'Family not found');
      }
      throw error;
    }
  }

  async getFamily(familyId: string, actorId: string): Promise<FamilyResponse> {
    await this.requireMembership(familyId, actorId);
    const family = await this.families.findById(familyId);
    if (!family) {
      throw new AppError(404, 'Not Found', 'Family not found');
    }
    return toFamily(family);
  }

  async updateFamily(familyId: string, actorId: string, input: UpdateFamilyInput): Promise<FamilyResponse> {
    await this.requireHouseholdProfile(familyId, actorId);
    try {
      const family = await this.families.update(familyId, {
        familyName: input.familyName?.trim(),
        inactivityThresholdDays: input.inactivityThresholdDays,
      });
      const saved = toFamily(family);
      await recordActivity({
        familyId,
        actorId,
        title: 'Family updated',
        message: `${saved.familyName} was updated.`,
        notificationType: 'SYSTEM',
        relatedEntityType: 'family',
        relatedEntityId: familyId,
      });
      return saved;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new AppError(404, 'Not Found', 'Family not found');
      }
      throw error;
    }
  }

  async listMemberships(familyId: string, actorId: string): Promise<FamilyMembershipResponse[]> {
    await this.requireMembership(familyId, actorId);
    const memberships = await this.families.listMemberships(familyId);
    return memberships.map(toMembership);
  }

  async addMembership(familyId: string, actorId: string, input: CreateMembershipInput): Promise<FamilyMembershipResponse> {
    const actor = await this.requireManager(familyId, actorId);
    this.assertCanGrant(actor.role, input.role);
    const user = await this.users.findActiveById(input.userId);
    if (!user) {
      throw new AppError(404, 'Not Found', 'User not found');
    }

    try {
      const membership = await this.families.createMembership({
        familyId,
        userId: input.userId,
        role: input.role,
      });
      return toMembership(membership);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError(409, 'Conflict', 'User is already a member of this family');
      }
      throw error;
    }
  }

  async updateMembership(
    familyId: string,
    membershipId: string,
    actorId: string,
    input: UpdateMembershipInput,
  ): Promise<FamilyMembershipResponse> {
    const actor = await this.requireManager(familyId, actorId);
    const membership = await this.requireFamilyMembership(familyId, membershipId);
    if (input.role === 'OWNER' && membership.role !== 'OWNER') {
      const target = await this.membershipStanding(familyId, membership.userId);
      if (!canReceiveOwnership(target)) {
        throw new AppError(400, 'Bad Request', 'Choose a Full Access member');
      }
    }
    this.assertCanGrant(actor.role, input.role);
    this.assertCanChange(actor.role, membership.role);
    if (membership.role === 'OWNER' && input.role !== 'OWNER') {
      await this.assertOwnerRemains(familyId);
    }
    const saved = input.role === 'OWNER'
      ? await this.families.appointOwner(familyId, membership.userId, membership.id)
      : await this.families.updateMembershipRole(membership.id, input.role);
    return toMembership(saved);
  }

  async removeMembership(familyId: string, membershipId: string, actorId: string): Promise<void> {
    const actor = await this.membershipStanding(familyId, actorId);
    const membership = await this.requireFamilyMembership(familyId, membershipId);
    const target = await this.membershipStanding(familyId, membership.userId);
    if (!canRemoveMembers(actor, target)) {
      throw new AppError(403, 'Forbidden', target.role === 'OWNER' ? 'Nobody can remove the household owner' : 'Full Access can remove standard members only');
    }
    const { familyLifecycle } = await import('./family-lifecycle.service.js');
    await familyLifecycle.releaseRemovedMember(membership.userId, familyId);
  }

  private async requirePrimary(userId: string) {
    const membership = await this.families.findPrimaryMembership(userId);
    if (!membership) {
      throw new AppError(404, 'Not Found', 'Family not found');
    }
    return membership;
  }

  private async claimLinkedHouseholds(userId: string): Promise<void> {
    const user = await this.users.findActiveById(userId);
    if (!user) return;
    const mobileKey = phoneKey(user.mobile);
    // An entered email is not verified, so it cannot join a household by itself.
    const profiles = await this.families.findProfilesForClaim(null, mobileKey);
    let linked = false;
    for (const profile of profiles) {
      if (profile.userId && profile.userId !== userId) continue;
      if (!profile.userId) {
        await this.families.linkMemberUser(profile.id, userId);
        linked = true;
      }
      const existing = await this.families.findMembership(profile.familyId, userId);
      if (!existing) {
        try {
          await this.families.createMembership({ familyId: profile.familyId, userId, role: 'MEMBER' });
          linked = true;
          await this.families.restoreOriginRecords(userId, profile.familyId);
        } catch (error) {
          if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
        }
      }
    }
    if (linked) await this.families.discardSoloOwnedFamilies(userId);
  }

  private async requireMembership(familyId: string, userId: string): Promise<FamilyMembership> {
    const family = await this.families.findById(familyId);
    if (!family) {
      throw new AppError(404, 'Not Found', 'Family not found');
    }
    const membership = await this.families.findMembership(familyId, userId);
    if (!membership) {
      throw new AppError(404, 'Not Found', 'Family not found');
    }
    return membership;
  }

  private async requireManager(familyId: string, userId: string): Promise<FamilyMembership> {
    const standing = await this.membershipStanding(familyId, userId);
    if (!canInviteMembers(standing)) {
      throw new AppError(403, 'Forbidden', 'Owner or admin access is required');
    }
    return standing.membership;
  }

  private async requireHouseholdProfile(familyId: string, userId: string): Promise<FamilyMembership> {
    const standing = await this.membershipStanding(familyId, userId);
    if (!canManageHouseholdProfile(standing)) {
      throw new AppError(403, 'Forbidden', 'Only the Owner or a Full Access member can update household information');
    }
    return standing.membership;
  }

  private async requireFamilyMembership(familyId: string, membershipId: string): Promise<FamilyMembership> {
    const membership = await this.families.findMembershipById(familyId, membershipId);
    if (!membership) {
      throw new AppError(404, 'Not Found', 'Membership not found');
    }
    return membership;
  }

  private assertCanGrant(actorRole: FamilyRole, role: FamilyRole): void {
    if (canGrantMembershipRole(actorRole, role)) return;
    if (role === 'OWNER') throw new AppError(403, 'Forbidden', 'Only an owner can assign the owner role');
    throw new AppError(403, 'Forbidden', 'Only the family owner can assign the admin role');
  }

  private assertCanChange(actorRole: FamilyRole, targetRole: FamilyRole): void {
    if (targetRole === 'OWNER' && actorRole !== 'OWNER') {
      throw new AppError(403, 'Forbidden', 'Only an owner can change an owner membership');
    }
  }

  private async assertOwnerRemains(familyId: string): Promise<void> {
    const owners = await this.families.countRole(familyId, 'OWNER');
    if (owners <= 1) {
      throw new AppError(400, 'Bad Request', 'The family must keep one owner');
    }
  }
}

function toFamily(family: Family): FamilyResponse {
  return {
    id: family.id,
    familyName: family.familyName,
    lastCheckInAt: family.lastCheckInAt?.toISOString() ?? null,
    inactivityThresholdDays: family.inactivityThresholdDays,
    createdAt: family.createdAt.toISOString(),
    updatedAt: family.updatedAt.toISOString(),
  };
}

function toMembership(membership: FamilyMembership): FamilyMembershipResponse {
  return {
    id: membership.id,
    familyId: membership.familyId,
    userId: membership.userId,
    role: membership.role,
    joinedAt: membership.joinedAt?.toISOString() ?? null,
  };
}
