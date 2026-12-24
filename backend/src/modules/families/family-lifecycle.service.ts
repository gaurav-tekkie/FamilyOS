import type { FamilyMember, FamilyRole } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { phoneKey } from '../../utils/phone.js';
import { userRepository } from '../auth/user.repository.js';
import { activeLegacyGrants } from '../legacy/legacy-access.js';
import { handoffAuthorLegacyPlan, revokeLegacyAccessForUser } from '../legacy/legacy-release.service.js';
import { notificationRepository } from '../notifications/notifications.repository.js';
import { familyRepository, restoreUntilFrom, type FamilyRepository, type RestorationProfile } from './family.repository.js';
import { failHouseholdTransitionIfRequested } from './household-transition.js';
import { canDeleteHousehold, canLeaveHousehold, canReceiveOwnership, canTransferOwnership, isFullAccess } from './member-permissions.js';

export type EligibleOwner = {
  userId: string | null;
  memberId: string | null;
  fullName: string;
  relationship: string;
  label: string;
  hasAccount: boolean;
};

export type LeaveImpact = {
  role: FamilyRole;
  familyId: string;
  familyName: string;
  memberCount: number;
  canLeave: boolean;
  blockedReason: string | null;
  sharedDocumentCount: number;
  sharedAccountCount: number;
  sharedTaskCount: number;
  sharedMemberCount: number;
  ownedDocumentCount: number;
  restoreUntil: string;
  requiresGuardian: boolean;
  canDissolve: boolean;
  eligibleOwners: EligibleOwner[];
};

export type LeaveResult = {
  familyId: string;
  familyName: string;
  previousFamilyId: string;
};

function ageYears(value: Date | null): number | null {
  if (!value) return null;
  const born = new Date(value);
  if (Number.isNaN(born.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - born.getFullYear();
  const month = now.getMonth() - born.getMonth();
  if (month < 0 || (month === 0 && now.getDate() < born.getDate())) age -= 1;
  return age;
}

function isDependent(member: Pick<FamilyMember, 'relationship' | 'dateOfBirth'>): boolean {
  const age = ageYears(member.dateOfBirth);
  if (age !== null) return age < 18;
  return member.relationship === 'CHILD';
}

function adultLabel(relationship: string | null): string {
  if (relationship === 'SPOUSE') return 'Spouse';
  if (relationship === 'CHILD') return 'Adult child';
  return 'Adult family member';
}

function ownsDocument(document: { ownerMemberId: string | null; createdByUserId?: string | null; uploadedById: string | null }, memberIds: Set<string>, userId: string): boolean {
  if (document.ownerMemberId && memberIds.has(document.ownerMemberId)) return true;
  return !document.ownerMemberId && (document.createdByUserId === userId || document.uploadedById === userId);
}

function ownsAsset(asset: { ownerMemberId: string | null; createdByUserId: string | null }, memberIds: Set<string>, userId: string): boolean {
  if (asset.createdByUserId === userId) return true;
  return Boolean(asset.ownerMemberId && memberIds.has(asset.ownerMemberId));
}

/** Records this person can see and will lose. Uses visibility, the same rule as the vault. */
function visibleToLeaver(visibility: string, id: string, shareIds: Set<string>, grantIds: Set<string>): boolean {
  if (visibility === 'HOUSEHOLD') return true;
  if (visibility === 'SHARED' && shareIds.has(id)) return true;
  if (grantIds.has(id)) return true;
  return false;
}

export class FamilyLifecycleService {
  constructor(
    private readonly families = familyRepository,
    private readonly users = userRepository,
    private readonly notifications = notificationRepository,
  ) {}

  async leaveImpact(userId: string): Promise<LeaveImpact> {
    const context = await this.context(userId);
    return context.impact;
  }

  async audit(userId: string): Promise<{ eventType: string; message: string; familyId: string; createdAt: string }[]> {
    const membership = await this.families.findPrimaryMembership(userId);
    if (!membership) throw new AppError(404, 'Not Found', 'Family not found');
    const events = await this.families.listAudit(membership.familyId);
    return events.map((event) => ({
      eventType: event.eventType,
      message: event.message,
      familyId: event.familyId,
      createdAt: event.createdAt.toISOString(),
    }));
  }

  async leave(userId: string, confirmation: string): Promise<LeaveResult> {
    if (confirmation !== 'LEAVE') throw new AppError(400, 'Bad Request', 'Type LEAVE to continue');
    const context = await this.context(userId);
    if (!context.impact.canLeave) {
      throw new AppError(400, 'Bad Request', context.impact.blockedReason ?? 'You cannot leave this family yet');
    }
    const name = context.user.fullName.trim();
    await this.families.recordAudit({
      familyId: context.familyId,
      actorUserId: userId,
      eventType: 'FamilyLeaveInitiated',
      message: `${name} started leaving ${context.familyName}`,
    });
    const created = await this.spinOut(userId, context.familyId, true, false);
    await this.families.recordAudit({
      familyId: context.familyId,
      actorUserId: userId,
      eventType: 'FamilyLeaveCompleted',
      message: `${name} left ${context.familyName}`,
    });
    await this.families.recordAudit({
      familyId: created.familyId,
      actorUserId: userId,
      eventType: 'FamilyLeaveCompleted',
      message: 'You have successfully created your own family.',
    });
    const remaining = await this.families.listMemberships(context.familyId);
    for (const membership of remaining) {
      if (membership.userId === userId) continue;
      await this.notifications.create({
        familyId: context.familyId,
        userId: membership.userId,
        notificationType: 'ACCESS',
        title: 'Family update',
        message: `${name} left the family.`,
        relatedEntityType: 'family',
        relatedEntityId: context.familyId,
      });
    }
    await this.notifications.create({
      familyId: created.familyId,
      userId,
      notificationType: 'SYSTEM',
      title: 'Your family',
      message: 'You have successfully created your own family.',
      relatedEntityType: 'family',
      relatedEntityId: created.familyId,
    });
    return { familyId: created.familyId, familyName: created.familyName, previousFamilyId: context.familyId };
  }

  async transferOwnership(actorId: string, input: { userId?: string; memberId?: string }): Promise<{ familyId: string; ownerId: string }> {
    const membership = await this.families.findPrimaryMembership(actorId);
    if (!membership) throw new AppError(404, 'Not Found', 'Family not found');
    if (!canTransferOwnership({ role: membership.role, accessLevel: 0 })) {
      throw new AppError(403, 'Forbidden', 'Only the family owner can transfer ownership');
    }
    const targetUserId = await this.resolveOwner(membership.familyId, actorId, input);
    if (targetUserId === actorId) throw new AppError(400, 'Bad Request', 'Choose another family member');
    const target = await this.families.findMembership(membership.familyId, targetUserId);
    if (!target) throw new AppError(400, 'Bad Request', 'Choose a family member with an account');
    const members = await this.families.listActiveMembers(membership.familyId);
    const profile = members.find((member) => member.userId === targetUserId);
    if (profile && isDependent(profile)) throw new AppError(400, 'Bad Request', 'Choose an adult family member');
    const accessLevel = members
      .filter((member) => member.userId === targetUserId)
      .reduce((highest, member) => Math.max(highest, member.accessLevel), 0);
    if (!canReceiveOwnership({ role: target.role, accessLevel })) {
      throw new AppError(400, 'Bad Request', 'Choose a Full Access member');
    }
    const [actor, nextOwner] = await Promise.all([
      this.users.findActiveById(actorId),
      this.users.findActiveById(targetUserId),
    ]);
    if (!actor || !nextOwner) throw new AppError(404, 'Not Found', 'User not found');
    await this.families.appointOwner(membership.familyId, target.userId, target.id);
    const message = `Ownership transferred from ${actor.fullName.trim()} to ${nextOwner.fullName.trim()}`;
    await this.families.recordAudit({
      familyId: membership.familyId,
      actorUserId: actorId,
      eventType: 'OwnershipTransferred',
      message,
    });
    for (const userId of [actorId, targetUserId]) {
      await this.notifications.create({
        familyId: membership.familyId,
        userId,
        notificationType: 'ACCESS',
        title: 'Ownership transferred',
        message,
        relatedEntityType: 'family',
        relatedEntityId: membership.familyId,
      });
    }
    return { familyId: membership.familyId, ownerId: targetUserId };
  }

  async dissolve(userId: string, confirmation: string): Promise<{ familyId: string; familyName: string; previousFamilyId: string }> {
    if (confirmation !== 'DISSOLVE') throw new AppError(400, 'Bad Request', 'Type DISSOLVE to continue');
    const membership = await this.families.findPrimaryMembership(userId);
    if (!membership) throw new AppError(404, 'Not Found', 'Family not found');
    if (!canDeleteHousehold({ role: membership.role, accessLevel: 0 })) {
      throw new AppError(403, 'Forbidden', 'Only the family owner can dissolve the family');
    }
    const members = await this.families.listActiveMembers(membership.familyId);
    if (members.some((member) => member.userId === userId && member.isGuardian)) {
      throw new AppError(400, 'Bad Request', 'You are a legal guardian. Remove that role before dissolving the family.');
    }
    const memberships = await this.families.listMemberships(membership.familyId);
    await this.families.recordAudit({
      familyId: membership.familyId,
      actorUserId: userId,
      eventType: 'FamilyDissolved',
      message: 'Family dissolved',
    });
    let created = { familyId: membership.familyId, familyName: membership.family.familyName };
    for (const row of memberships) {
      const personal = await this.spinOut(row.userId, membership.familyId, false, false);
      await this.families.recordAudit({
        familyId: personal.familyId,
        actorUserId: row.userId,
        eventType: 'FamilyDissolved',
        message: 'Family dissolved',
      });
      await this.notifications.create({
        familyId: personal.familyId,
        userId: row.userId,
        notificationType: 'SYSTEM',
        title: 'Your family',
        message: 'You have successfully created your own family.',
        relatedEntityType: 'family',
        relatedEntityId: personal.familyId,
      });
      if (row.userId === userId) created = personal;
    }
    return { ...created, previousFamilyId: membership.familyId };
  }

  private async context(userId: string): Promise<{
    user: { fullName: string };
    familyId: string;
    familyName: string;
    impact: LeaveImpact;
  }> {
    const membership = await this.families.findPrimaryMembership(userId);
    if (!membership) throw new AppError(404, 'Not Found', 'Family not found');
    const user = await this.users.findActiveById(userId);
    if (!user) throw new AppError(401, 'Unauthorized', 'Sign in again');
    const [members, memberships, documents, assets, instructions, documentShares, assetShares, legacyGrants] = await Promise.all([
      this.families.listActiveMembers(membership.familyId),
      this.families.listMemberships(membership.familyId),
      this.families.listDocuments(membership.familyId),
      this.families.listAssets(membership.familyId),
      this.families.listInstructions(membership.familyId),
      this.families.actorDocumentShares(membership.familyId, userId),
      this.families.actorAssetShares(membership.familyId, userId),
      activeLegacyGrants(userId, membership.familyId),
    ]);
    const mine = members.filter((member) => member.userId === userId);
    const memberIds = new Set(mine.map((member) => member.id));
    const documentShareIds = new Set(documentShares.map((share) => share.documentId));
    const assetShareIds = new Set(assetShares.map((share) => share.assetId));
    const ownedDocuments = documents.filter((document) => ownsDocument(document, memberIds, userId));
    const sharedDocuments = documents.filter((document) => visibleToLeaver(document.visibility, document.id, documentShareIds, legacyGrants.documents) && !ownsDocument(document, memberIds, userId));
    const sharedAssets = assets.filter((asset) => visibleToLeaver(asset.visibility, asset.id, assetShareIds, legacyGrants.assets) && !ownsAsset(asset, memberIds, userId));
    const sharedTasks = instructions.filter((instruction) => instruction.createdById !== userId).length
      + sharedDocuments.filter((document) => document.expiryDate).length
      + sharedAssets.filter((asset) => asset.renewalDate || asset.maturityDate).length;
    const dependents = members.filter((member) => member.userId !== userId && isDependent(member));
    const guardians = members.filter((member) => member.isGuardian);
    const actorIsGuardian = mine.some((member) => member.isGuardian);
    const soleGuardian = actorIsGuardian && guardians.length === 1 && dependents.length > 0;
    const others = members.filter((member) => member.userId !== userId).length > 0 || memberships.some((row) => row.userId !== userId);
    const accounts = await this.users.findActiveAccounts();
    const eligibleOwners = this.eligibleOwners(userId, members, memberships, accounts);

    let blockedReason: string | null = null;
    if (soleGuardian) {
      blockedReason = 'Assign another guardian, transfer the dependent, or remove the dependent profile before leaving.';
    } else if (!canLeaveHousehold({ role: membership.role, accessLevel: 0 })) {
      blockedReason = 'You must transfer ownership before leaving this family.';
    }

    return {
      user,
      familyId: membership.familyId,
      familyName: membership.family.familyName,
      impact: {
        role: membership.role,
        familyId: membership.familyId,
        familyName: membership.family.familyName,
        memberCount: members.length,
        canLeave: blockedReason === null,
        blockedReason,
        sharedDocumentCount: sharedDocuments.length,
        sharedAccountCount: sharedAssets.length,
        sharedTaskCount: sharedTasks,
        sharedMemberCount: members.filter((member) => member.userId !== userId).length,
        ownedDocumentCount: ownedDocuments.length,
        restoreUntil: restoreUntilFrom(new Date()).toISOString(),
        requiresGuardian: soleGuardian,
        canDissolve: membership.role === 'OWNER' && others && !actorIsGuardian,
        eligibleOwners: membership.role === 'OWNER' ? eligibleOwners : [],
      },
    };
  }

  private eligibleOwners(
    actorId: string,
    members: FamilyMember[],
    memberships: { userId: string; role: FamilyRole }[],
    accounts: { id: string; fullName: string; mobile: string | null }[],
  ): EligibleOwner[] {
    const listed = new Set<string>();
    const owners: EligibleOwner[] = [];
    for (const member of members) {
      if (member.relationship === 'SELF' || member.userId === actorId || isDependent(member)) continue;
      if (!isFullAccess({ role: 'MEMBER', accessLevel: member.accessLevel })) continue;
      const account = this.accountFor(member, accounts);
      if (account?.id === actorId) continue;
      owners.push({
        memberId: member.id,
        userId: account?.id ?? null,
        fullName: member.fullName,
        relationship: member.relationship,
        label: adultLabel(member.relationship),
        hasAccount: Boolean(account),
      });
      if (account) listed.add(account.id);
    }
    for (const row of memberships) {
      if (row.userId === actorId || listed.has(row.userId)) continue;
      const profile = members.find((member) => member.userId === row.userId);
      if (profile && isDependent(profile)) continue;
      if (!isFullAccess({ role: row.role, accessLevel: profile?.accessLevel ?? 0 })) continue;
      const account = accounts.find((item) => item.id === row.userId);
      owners.push({
        memberId: profile?.id ?? null,
        userId: row.userId,
        fullName: profile?.fullName ?? account?.fullName ?? 'Family member',
        relationship: profile?.relationship ?? 'OTHER',
        label: adultLabel(profile?.relationship ?? null),
        hasAccount: true,
      });
    }
    return owners;
  }

  private accountFor(member: FamilyMember, accounts: { id: string; fullName: string; mobile: string | null }[]) {
    if (member.userId) {
      const linked = accounts.find((account) => account.id === member.userId);
      if (linked) return linked;
    }
    const key = phoneKey(member.mobile);
    if (!key) return null;
    return accounts.find((account) => phoneKey(account.mobile) === key) ?? null;
  }

  private async resolveOwner(familyId: string, actorId: string, input: { userId?: string; memberId?: string }): Promise<string> {
    if (input.memberId) {
      const members = await this.families.listActiveMembers(familyId);
      const member = members.find((item) => item.id === input.memberId);
      if (!member) throw new AppError(400, 'Bad Request', 'Choose a family member');
      if (isDependent(member)) throw new AppError(400, 'Bad Request', 'Choose an adult family member');
      const account = this.accountFor(member, await this.users.findActiveAccounts());
      if (!account || account.id === actorId) {
        throw new AppError(400, 'Bad Request', `${member.fullName} must sign up with their phone number before becoming the owner.`);
      }
      if (member.userId !== account.id) await this.families.linkMemberUser(member.id, account.id);
      const existing = await this.families.findMembership(familyId, account.id);
      if (!existing) await this.families.createMembership({ familyId, userId: account.id, role: 'MEMBER' });
      return account.id;
    }
    const targetUserId = input.userId ?? '';
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetUserId)) {
      throw new AppError(400, 'Bad Request', 'Choose a family member');
    }
    return targetUserId;
  }

  async releaseRemovedMember(userId: string, sourceFamilyId: string): Promise<{ familyId: string; familyName: string }> {
    const released = await this.spinOut(userId, sourceFamilyId, false, true);
    await this.families.recordAudit({
      familyId: sourceFamilyId,
      actorUserId: userId,
      eventType: 'FamilyMemberRemoved',
      message: 'A member was removed. Their personal records stayed with them.',
    });
    return released;
  }

  private async spinOut(userId: string, sourceFamilyId: string, remember: boolean, createdOnly: boolean): Promise<{ familyId: string; familyName: string }> {
    const user = await this.users.findActiveById(userId);
    if (!user) throw new AppError(404, 'Not Found', 'User not found');
    return prisma.$transaction(async (tx) => {
      const families = this.families.withClient(tx);
      if (remember) await this.rememberDeparture(sourceFamilyId, userId, user.mobile, families);
      await families.revokeCreatorSharing(sourceFamilyId, userId);
      await revokeLegacyAccessForUser(userId, new Date(), tx);
      failHouseholdTransitionIfRequested('sharing');
      const home = await families.soloHome(userId, sourceFamilyId);
      const familyName = home?.familyName ?? `${user.fullName.trim()}'s family`;
      const familyId = home?.id ?? (await families.createWithOwner(familyName, userId)).id;
      const profileId = home?.profileId ?? (await families.createOwnerProfile({
        familyId,
        userId,
        fullName: user.fullName.trim(),
        mobile: user.mobile,
        email: user.email,
      })).id;
      await families.movePersonalRecords(sourceFamilyId, userId, familyId, profileId, createdOnly);
      failHouseholdTransitionIfRequested('records');
      const reason = remember ? 'AUTHOR_LEFT_HOUSEHOLD' : createdOnly ? 'AUTHOR_REMOVED' : 'AUTHOR_HOUSEHOLD_DISSOLVED';
      const frozen = await handoffAuthorLegacyPlan({ userId, sourceFamilyId, targetFamilyId: familyId, reason }, new Date(), tx);
      if (frozen) {
        await families.recordAudit({
          familyId: sourceFamilyId,
          actorUserId: userId,
          eventType: 'LegacyPlanFrozen',
          message: reason === 'AUTHOR_REMOVED'
            ? 'The personal Legacy plan was paused because the author was removed. Nothing was released.'
            : 'The personal Legacy plan was paused because the author left the household. Nothing was released.',
        });
      }
      failHouseholdTransitionIfRequested('freeze');
      const old = await families.findMembership(sourceFamilyId, userId);
      if (old) await families.deleteMembership(old.id);
      await families.detachProfiles(sourceFamilyId, userId);
      failHouseholdTransitionIfRequested('membership');
      return { familyId, familyName };
    }, { timeout: 30_000, maxWait: 10_000 });
  }

  private async rememberDeparture(familyId: string, userId: string, mobile: string | null, families: FamilyRepository = this.families): Promise<void> {
    const key = phoneKey(mobile);
    if (!key) return;
    const [membership, profiles] = await Promise.all([
      families.findMembership(familyId, userId),
      families.listActiveMembers(familyId),
    ]);
    if (!membership) return;
    const mine = profiles.filter((profile) => profile.userId === userId);
    const stored: RestorationProfile[] = mine.map((profile) => ({
      id: profile.id,
      fullName: profile.fullName,
      nickname: profile.nickname,
      mobile: profile.mobile,
      email: profile.email,
      relationship: profile.relationship,
      dateOfBirth: profile.dateOfBirth ? profile.dateOfBirth.toISOString().slice(0, 10) : null,
      photoUrl: profile.photoUrl,
      accessLevel: profile.accessLevel,
      isGuardian: profile.isGuardian,
      isPrimaryFinancialManager: profile.isPrimaryFinancialManager,
    }));
    await families.rememberDeparture({
      familyId,
      userId,
      phoneKey: key,
      previousRole: membership.role,
      relationship: mine[0]?.relationship ?? 'OTHER',
      profiles: stored,
    });
  }
}

export const familyLifecycle = new FamilyLifecycleService();
