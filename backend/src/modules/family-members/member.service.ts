import type { FamilyMember } from '@prisma/client';
import { AppError } from '../../utils/app-error.js';
import { assertPhoto, readPhoto, writePhoto, type StoredPhoto } from '../families/photo.storage.js';
import type { UserRepository } from '../auth/user.repository.js';
import type { FamilyRepository } from '../families/family.repository.js';
import type { FamilyService } from '../families/family.service.js';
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
    return members.map(toMember);
  }

  async create(familyId: string, actorId: string, input: CreateMemberInput): Promise<FamilyMemberResponse> {
    await this.families.authorizeManager(familyId, actorId);
    await this.assertLinkedUser(familyId, input.userId);
    const member = await this.members.create({
      familyId,
      userId: input.userId ?? null,
      fullName: input.fullName.trim(),
      nickname: clean(input.nickname),
      mobile: clean(input.mobile),
      email: normalizeEmail(input.email),
      relationship: input.relationship,
      dateOfBirth: parseDate(input.dateOfBirth),
      photoUrl: clean(input.photoUrl),
      isPrimaryFinancialManager: input.isPrimaryFinancialManager ?? false,
      isExecutor: input.isExecutor ?? false,
      isGuardian: input.isGuardian ?? false,
      isEmergencyContact: input.isEmergencyContact ?? false,
      accessLevel: input.accessLevel ?? 0,
    });
    return toMember(member);
  }

  async get(familyId: string, memberId: string, actorId: string): Promise<FamilyMemberResponse> {
    await this.families.authorizeMember(familyId, actorId);
    return toMember(await this.requireMember(familyId, memberId));
  }

  async update(familyId: string, memberId: string, actorId: string, input: UpdateMemberInput): Promise<FamilyMemberResponse> {
    const member = await this.requireMember(familyId, memberId);
    await this.families.authorizeManager(member.familyId, actorId);
    if (input.userId !== undefined) {
      await this.assertLinkedUser(member.familyId, input.userId);
    }

    const data: UpdateMemberData = {};
    if (input.userId !== undefined) data.userId = input.userId;
    if (input.fullName !== undefined) data.fullName = input.fullName.trim();
    if (input.nickname !== undefined) data.nickname = clean(input.nickname);
    if (input.mobile !== undefined) data.mobile = clean(input.mobile);
    if (input.email !== undefined) data.email = normalizeEmail(input.email);
    if (input.relationship !== undefined) data.relationship = input.relationship;
    if (input.dateOfBirth !== undefined) data.dateOfBirth = parseDate(input.dateOfBirth);
    if (input.photoUrl !== undefined) data.photoUrl = clean(input.photoUrl);
    if (input.isPrimaryFinancialManager !== undefined) data.isPrimaryFinancialManager = input.isPrimaryFinancialManager;
    if (input.isExecutor !== undefined) data.isExecutor = input.isExecutor;
    if (input.isGuardian !== undefined) data.isGuardian = input.isGuardian;
    if (input.isEmergencyContact !== undefined) data.isEmergencyContact = input.isEmergencyContact;
    if (input.emergencyOptOut !== undefined) data.emergencyOptOut = input.emergencyOptOut;
    if (input.isEmergencyContact === true) data.emergencyOptOut = false;
    if (data.emergencyOptOut === true) data.isEmergencyContact = false;
    if (input.accessLevel !== undefined) data.accessLevel = input.accessLevel;
    if (input.isVerified !== undefined) data.isVerified = input.isVerified;
    if (input.profileCompletionPct !== undefined) data.profileCompletionPct = input.profileCompletionPct;
    if (input.lastReviewedAt !== undefined) {
      data.lastReviewedAt = input.lastReviewedAt === null ? null : new Date(input.lastReviewedAt);
    }

    return toMember(await this.members.update(member.id, data));
  }

  async savePhoto(familyId: string, memberId: string, actorId: string, file: { buffer: Buffer; mimetype: string; size: number }): Promise<FamilyMemberResponse> {
    await this.families.authorizeManager(familyId, actorId);
    assertPhoto(file);
    const member = await this.requireMember(familyId, memberId);
    const photoUrl = await writePhoto(`members/${familyId}/${member.id}`, file.mimetype, file.buffer);
    return toMember(await this.members.update(member.id, { photoUrl }));
  }

  async openPhoto(familyId: string, memberId: string, actorId: string): Promise<StoredPhoto> {
    await this.families.authorizeMember(familyId, actorId);
    const member = await this.members.findById(familyId, memberId);
    const photo = member?.photoUrl ? await readPhoto(member.photoUrl) : null;
    if (!photo) throw new AppError(404, 'Not Found', 'Member photo not found');
    return photo;
  }

  async restore(familyId: string, memberId: string, actorId: string): Promise<FamilyMemberResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const member = await this.members.findById(familyId, memberId);
    if (!member) {
      throw new AppError(404, 'Not Found', 'Member not found');
    }
    if (!member.isDeleted) {
      return toMember(member);
    }
    return toMember(await this.members.restore(member.id));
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
    await this.families.authorizeManager(member.familyId, actorId);
    const ownedAssets = await this.members.countOwnedAssets(member.id);
    if (ownedAssets > 0) {
      throw new AppError(400, 'Bad Request', 'Member still owns assets');
    }
    await this.members.softDelete(member.id);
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

function toMember(member: FamilyMember): FamilyMemberResponse {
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
    createdAt: member.createdAt.toISOString(),
    updatedAt: member.updatedAt.toISOString(),
  };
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
