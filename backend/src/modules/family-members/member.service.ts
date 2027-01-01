import type { FamilyMember, FamilyRole } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { MOBILE_MESSAGE, nationalMobile } from '../../utils/phone.js';
import { commitPhotoChange } from '../families/photo-replace.js';
import { assertClientPhotoUrl, assertPhoto, deleteStoredPhoto, readMemberPhoto, writePhoto, type StoredPhoto } from '../families/photo.storage.js';
import type { UserRepository } from '../auth/user.repository.js';
import type { FamilyRepository } from '../families/family.repository.js';
import type { FamilyService } from '../families/family.service.js';
import { familyLifecycle } from '../families/family-lifecycle.service.js';
import { canManageFamilyTree, canRemoveMembers } from '../families/member-permissions.js';
import { recordActivity } from '../notifications/activity.js';
import type { CreateMemberInput, FamilyMemberResponse, UpdateMemberInput } from './members.types.js';
import type { MemberRepository, UpdateMemberData } from './member.repository.js';

export class MemberService {
  constructor(
    private readonly members: MemberRepository,
    private readonly families: FamilyService,
    private readonly familyRecords: FamilyRepository,
    private readonly users: UserRepository,
  ) {}

  async list(familyId: string, actorId: string, includeDeleted: boolean): Promise<FamilyMemberResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    const members = await this.members.listByFamily(familyId, includeDeleted);
    const ownerUserId = await this.ownerUserId(familyId);
    return members.map((member) => toMember(member, ownerUserId));
  }

  async create(familyId: string, actorId: string, input: CreateMemberInput): Promise<FamilyMemberResponse> {
    await this.families.authorizeManager(familyId, actorId);
    assertClientPhotoUrl(input.photoUrl);
    await this.assertLinkedUser(familyId, input.userId);
    await this.assertOwnerIsNotHelper(familyId, input.userId ?? null, input.relationship, input.isExecutor === true || input.accessLevel === 2);
    const mobile = mobileValue(input.mobile);
    if (mobile) {
      const existing = await this.members.findActiveByPhone(familyId, mobile);
      if (existing?.linkEnabled === false) return this.relink(existing, input, actorId);
      if (existing) {
        await this.joinMatchingAccount(mobile);
        throw new AppError(409, 'Conflict', 'A household member with this phone number already exists');
      }
    } else {
      const existing = await this.members.findActiveByIdentity(familyId, input.fullName.trim(), input.relationship);
      if (existing) throw new AppError(409, 'Conflict', 'This household member already exists');
    }
    const member = await this.members.create({
      familyId,
      userId: input.userId ?? null,
      fullName: input.fullName.trim(),
      nickname: clean(input.nickname),
      mobile,
      email: normalizeEmail(input.email),
      relationship: input.relationship,
      dateOfBirth: parseDate(input.dateOfBirth),
      photoUrl: null,
      isPrimaryFinancialManager: input.isPrimaryFinancialManager ?? false,
      isExecutor: input.isExecutor ?? false,
      isGuardian: input.isGuardian ?? false,
      isEmergencyContact: input.isEmergencyContact ?? false,
      accessLevel: input.accessLevel ?? 0,
    });
    await this.joinMatchingAccount(mobile);
    const saved = await this.present(member);
    await recordActivity({
      familyId,
      actorId,
      title: 'Family member added',
      message: `${saved.fullName} was added.`,
      notificationType: 'ACCESS',
      relatedEntityType: 'family_member',
      relatedEntityId: saved.id,
    });
    return saved;
  }

  async get(familyId: string, memberId: string, actorId: string): Promise<FamilyMemberResponse> {
    await this.families.authorizeMember(familyId, actorId);
    return this.present(await this.requireMember(familyId, memberId));
  }

  async update(familyId: string, memberId: string, actorId: string, input: UpdateMemberInput): Promise<FamilyMemberResponse> {
    const member = await this.requireMember(familyId, memberId);
    const standing = await this.families.membershipStanding(member.familyId, actorId);
    const ownProfile = member.userId === actorId;
    if (!ownProfile && !canManageFamilyTree(standing)) {
      throw new AppError(403, 'Forbidden', 'You can update your own profile');
    }
    if (!canManageFamilyTree(standing) && changesHouseholdRole(input)) {
      throw new AppError(403, 'Forbidden', 'Owner or admin access is required');
    }
    if (input.userId !== undefined) {
      await this.assertLinkedUser(member.familyId, input.userId);
    }

    const data: UpdateMemberData = {};
    if (input.userId !== undefined) data.userId = input.userId;
    if (input.fullName !== undefined) data.fullName = input.fullName.trim();
    if (input.nickname !== undefined) data.nickname = clean(input.nickname);
    if (input.mobile !== undefined) {
      data.mobile = mobileValue(input.mobile);
      if (data.mobile) data.linkEnabled = true;
    }
    if (input.email !== undefined) data.email = normalizeEmail(input.email);
    if (input.relationship !== undefined && member.relationship === 'SELF') data.relationship = 'SELF';
    else if (input.relationship !== undefined) data.relationship = input.relationship;
    if (input.dateOfBirth !== undefined) data.dateOfBirth = parseDate(input.dateOfBirth);
    if (input.photoUrl !== undefined) {
      assertClientPhotoUrl(input.photoUrl);
      data.photoUrl = null;
    }
    if (input.isPrimaryFinancialManager !== undefined) data.isPrimaryFinancialManager = input.isPrimaryFinancialManager;
    if (input.isExecutor !== undefined) data.isExecutor = input.isExecutor;
    if (input.accessLevel !== undefined && input.accessLevel >= 4) data.isExecutor = false;
    if (input.accessLevel === 2) data.isExecutor = true;
    if (input.isGuardian !== undefined) data.isGuardian = input.isGuardian;
    if (input.isEmergencyContact !== undefined) data.isEmergencyContact = input.isEmergencyContact;
    if (input.emergencyOptOut !== undefined) data.emergencyOptOut = input.emergencyOptOut;
    if (input.isEmergencyContact === true) data.emergencyOptOut = false;
    if (data.emergencyOptOut === true) data.isEmergencyContact = false;
    if (input.accessLevel !== undefined) data.accessLevel = input.accessLevel;
    if (data.isExecutor === true) {
      await this.assertOwnerIsNotHelper(member.familyId, member.userId, member.relationship, true);
    }
    if (input.isVerified !== undefined) data.isVerified = input.isVerified;
    if (input.profileCompletionPct !== undefined) data.profileCompletionPct = input.profileCompletionPct;
    if (input.lastReviewedAt !== undefined) {
      data.lastReviewedAt = input.lastReviewedAt === null ? null : new Date(input.lastReviewedAt);
    }

    const previousPhoto = member.photoUrl;
    const saved = await this.present(await this.members.update(member.id, data));
    if (data.photoUrl === null && previousPhoto) await deleteStoredPhoto(previousPhoto).catch(() => undefined);
    if (data.mobile) await this.joinMatchingAccount(data.mobile);
    await recordActivity({
      familyId: member.familyId,
      actorId,
      title: 'Family member updated',
      message: `${saved.fullName} was updated.`,
      notificationType: 'ACCESS',
      relatedEntityType: 'family_member',
      relatedEntityId: saved.id,
    });
    return saved;
  }

  async savePhoto(familyId: string, memberId: string, actorId: string, file: { buffer: Buffer; mimetype: string; size: number }): Promise<FamilyMemberResponse> {
    assertPhoto(file);
    const member = await this.requireMember(familyId, memberId);
    const standing = await this.families.membershipStanding(familyId, actorId);
    if (member.userId !== actorId && !canManageFamilyTree(standing)) {
      throw new AppError(403, 'Forbidden', 'You can update your own profile');
    }
    const photoUrl = await writePhoto(`members/${familyId}/${member.id}`, file.mimetype, file.buffer);
    const saved = await this.present(await commitPhotoChange({
      previous: member.photoUrl,
      next: photoUrl,
      commit: (previous, next) => this.members.replacePhotoUrl(member.id, previous, next),
    }));
    await recordActivity({
      familyId,
      actorId,
      title: 'Family photo updated',
      message: `${saved.fullName}'s photo was updated.`,
      notificationType: 'ACCESS',
      relatedEntityType: 'family_member',
      relatedEntityId: saved.id,
    });
    return saved;
  }

  async openPhoto(familyId: string, memberId: string, actorId: string): Promise<StoredPhoto> {
    await this.families.authorizeMember(familyId, actorId);
    const member = await this.members.findById(familyId, memberId);
    const photo = member ? await readMemberPhoto(member.id, member.photoUrl) : null;
    if (!photo) throw new AppError(404, 'Not Found', 'Member photo not found');
    return photo;
  }

  async deletePhoto(familyId: string, memberId: string, actorId: string): Promise<void> {
    const member = await this.requireMember(familyId, memberId);
    const standing = await this.families.membershipStanding(familyId, actorId);
    if (member.userId !== actorId && !canManageFamilyTree(standing)) {
      throw new AppError(403, 'Forbidden', 'You can update your own profile');
    }
    if (!member.photoUrl) return;
    await commitPhotoChange({
      previous: member.photoUrl,
      next: null,
      commit: (previous, next) => this.members.replacePhotoUrl(member.id, previous, next),
    });
  }

  async restore(familyId: string, memberId: string, actorId: string): Promise<FamilyMemberResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const member = await this.members.findById(familyId, memberId);
    if (!member) {
      throw new AppError(404, 'Not Found', 'Member not found');
    }
    if (!member.isDeleted) {
      return this.present(member);
    }
    const saved = await this.present(await this.members.restore(member.id));
    await recordActivity({
      familyId,
      actorId,
      title: 'Family member restored',
      message: `${saved.fullName} was restored.`,
      notificationType: 'ACCESS',
      relatedEntityType: 'family_member',
      relatedEntityId: saved.id,
    });
    return saved;
  }

  async purge(familyId: string, memberId: string, actorId: string): Promise<void> {
    await this.families.authorizeManager(familyId, actorId);
    const member = await this.members.findById(familyId, memberId);
    if (!member) throw new AppError(404, 'Not Found', 'Member not found');
    if (!member.isDeleted) throw new AppError(400, 'Bad Request', 'Archive the member before deleting them');
    try {
      await this.members.destroy(member.id);
    } catch {
      throw new AppError(400, 'Bad Request', 'This member is still linked to other records and could not be deleted');
    }
  }

  async remove(familyId: string, memberId: string, actorId: string): Promise<void> {
    const member = await this.requireMember(familyId, memberId);
    const actor = await this.families.membershipStanding(member.familyId, actorId);
    const membership = member.userId ? await this.familyRecords.findMembership(member.familyId, member.userId) : null;
    const target = { role: membership?.role ?? 'MEMBER', accessLevel: member.accessLevel };
    if (!canRemoveMembers(actor, target)) {
      throw new AppError(403, 'Forbidden', target.role === 'OWNER' ? 'Nobody can remove the household owner' : 'Full Access can remove standard members only');
    }
    if (member.userId) {
      await familyLifecycle.releaseRemovedMember(member.userId, member.familyId);
    } else {
      await this.members.softDelete(member.id);
    }
    await recordActivity({
      familyId: member.familyId,
      actorId,
      title: 'Family member archived',
      message: `${member.fullName} was archived.`,
      notificationType: 'ACCESS',
      relatedEntityType: 'family_member',
      relatedEntityId: member.id,
    });
  }

  private async relink(existing: FamilyMember, input: CreateMemberInput, actorId: string): Promise<FamilyMemberResponse> {
    const mobile = mobileValue(input.mobile);
    const linkedUser = mobile ? await this.users.findActiveByMobile(mobile) : null;
    const userId = input.userId ?? linkedUser?.id ?? null;
    if (userId) {
      const membership = await this.familyRecords.findMembership(existing.familyId, userId);
      if (!membership) {
        await this.familyRecords.createMembership({ familyId: existing.familyId, userId, role: 'MEMBER' satisfies FamilyRole });
      }
    }
    const saved = await this.present(await this.members.update(existing.id, {
      userId,
      fullName: input.fullName.trim(),
      mobile,
      email: input.email === undefined ? existing.email : normalizeEmail(input.email),
      relationship: input.relationship,
      linkEnabled: true,
      isGuardian: input.isGuardian ?? existing.isGuardian,
    }));
    await this.joinMatchingAccount(mobile);
    await recordActivity({
      familyId: existing.familyId,
      actorId,
      title: 'Family member updated',
      message: `${saved.fullName} was updated.`,
      notificationType: 'ACCESS',
      relatedEntityType: 'family_member',
      relatedEntityId: saved.id,
    });
    return saved;
  }

  private async joinMatchingAccount(mobile: string | null): Promise<void> {
    if (!mobile) return;
    const account = await this.users.findActiveByMobile(mobile);
    if (account) await this.families.prepareHousehold(account.id);
  }

  private async ownerUserId(familyId: string): Promise<string | null> {
    const owner = await prisma.familyMembership.findFirst({ where: { familyId, role: 'OWNER' }, select: { userId: true } });
    return owner?.userId ?? null;
  }

  private async present(member: FamilyMember): Promise<FamilyMemberResponse> {
    return toMember(member, await this.ownerUserId(member.familyId));
  }

  private async assertOwnerIsNotHelper(familyId: string, userId: string | null, relationship: string, becomingHelper: boolean): Promise<void> {
    if (!becomingHelper) return;
    const owner = await prisma.familyMembership.findFirst({ where: { familyId, role: 'OWNER' }, select: { userId: true } });
    if (relationship === 'SELF' || (userId != null && owner?.userId === userId)) {
      throw new AppError(400, 'Bad Request', 'Executor should be the one who executes in your absence.');
    }
  }

  private async requireMember(familyId: string, memberId: string): Promise<FamilyMember> {
    const member = await this.members.findActiveById(familyId, memberId);
    if (!member) {
      throw new AppError(404, 'Not Found', 'Member not found');
    }
    return member;
  }

  private async assertLinkedUser(familyId: string, userId: string | null | undefined): Promise<void> {
    if (!userId) {
      return;
    }
    const user = await this.users.findActiveById(userId);
    if (!user) {
      throw new AppError(404, 'Not Found', 'User not found');
    }
    const membership = await this.familyRecords.findMembership(familyId, userId);
    if (!membership) {
      throw new AppError(400, 'Bad Request', 'User is not a member of this family');
    }
  }
}

function toMember(member: FamilyMember, ownerUserId: string | null): FamilyMemberResponse {
  return {
    id: member.id,
    familyId: member.familyId,
    userId: member.userId,
    fullName: member.fullName,
    nickname: member.nickname,
    mobile: member.mobile,
    email: member.email,
    relationship: member.relationship,
    dateOfBirth: member.dateOfBirth?.toISOString().slice(0, 10) ?? null,
    photoUrl: member.photoUrl,
    isPrimaryFinancialManager: member.isPrimaryFinancialManager,
    isExecutor: member.isExecutor,
    isGuardian: member.isGuardian,
    isEmergencyContact: member.isEmergencyContact,
    emergencyOptOut: member.emergencyOptOut,
    accessLevel: member.accessLevel,
    isVerified: member.isVerified,
    profileCompletionPct: member.profileCompletionPct === null ? null : Number(member.profileCompletionPct),
    lastReviewedAt: member.lastReviewedAt?.toISOString() ?? null,
    isDeleted: member.isDeleted,
    isOwner: Boolean(ownerUserId && member.userId === ownerUserId),
    createdAt: member.createdAt.toISOString(),
    updatedAt: member.updatedAt.toISOString(),
  };
}

function changesHouseholdRole(input: UpdateMemberInput): boolean {
  return input.userId !== undefined
    || input.relationship !== undefined
    || input.accessLevel !== undefined
    || input.isGuardian !== undefined
    || input.isExecutor !== undefined
    || input.isPrimaryFinancialManager !== undefined
    || input.isVerified !== undefined;
}

function mobileValue(value: string | null | undefined): string | null {
  if (!value?.trim()) return null;
  const mobile = nationalMobile(value);
  if (!mobile) throw new AppError(400, 'Bad Request', MOBILE_MESSAGE);
  return mobile;
}

function clean(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function normalizeEmail(email: string | null | undefined): string | null {
  const trimmed = email?.trim().toLowerCase();
  return trimmed ? trimmed : null;
}

function parseDate(value: string | null | undefined): Date | null {
  if (!value) {
    return null;
  }
  return new Date(`${value}T00:00:00.000Z`);
}
