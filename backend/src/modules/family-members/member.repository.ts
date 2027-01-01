import type { FamilyMember, PrismaClient, RelationshipType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { phoneKey } from '../../utils/phone.js';

const activeAsset = {
  OR: [{ isDeleted: false }, { isDeleted: null }],
};

export type CreateMemberData = {
  familyId: string;
  userId: string | null;
  fullName: string;
  nickname: string | null;
  mobile: string | null;
  email: string | null;
  relationship: RelationshipType;
  dateOfBirth: Date | null;
  photoUrl: string | null;
  isPrimaryFinancialManager: boolean;
  isExecutor: boolean;
  isGuardian: boolean;
  isEmergencyContact: boolean;
  accessLevel: number;
};

export type UpdateMemberData = Partial<Omit<CreateMemberData, 'familyId'>> & {
  isVerified?: boolean;
  profileCompletionPct?: number;
  lastReviewedAt?: Date | null;
  emergencyOptOut?: boolean;
  linkEnabled?: boolean;
};

export class MemberRepository {
  constructor(private readonly db: PrismaClient) {}

  listByFamily(familyId: string, includeDeleted: boolean): Promise<FamilyMember[]> {
    return this.db.familyMember.findMany({
      where: { familyId, ...(includeDeleted ? {} : { isDeleted: false }) },
      orderBy: { fullName: 'asc' },
    });
  }

  findActiveById(familyId: string, id: string): Promise<FamilyMember | null> {
    return this.db.familyMember.findFirst({
      where: { id, familyId, isDeleted: false },
    });
  }

  async findActiveByPhone(familyId: string, mobile: string): Promise<FamilyMember | null> {
    const key = phoneKey(mobile);
    if (!key) return null;
    const members = await this.db.familyMember.findMany({ where: { familyId, isDeleted: false, mobile: { not: null } } });
    return members.find((member) => phoneKey(member.mobile) === key) ?? null;
  }

  findActiveByIdentity(familyId: string, fullName: string, relationship: RelationshipType): Promise<FamilyMember | null> {
    return this.db.familyMember.findFirst({
      where: {
        familyId,
        isDeleted: false,
        relationship,
        fullName: { equals: fullName, mode: 'insensitive' },
      },
    });
  }

  findById(familyId: string, id: string): Promise<FamilyMember | null> {
    return this.db.familyMember.findFirst({
      where: { id, familyId },
    });
  }

  create(data: CreateMemberData): Promise<FamilyMember> {
    return this.db.familyMember.create({
      data: {
        ...data,
        isDeleted: false,
      },
    });
  }

  update(id: string, data: UpdateMemberData): Promise<FamilyMember> {
    return this.db.familyMember.update({
      where: { id },
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });
  }

  async replacePhotoUrl(id: string, previous: string | null, next: string | null): Promise<FamilyMember | null> {
    const result = await this.db.familyMember.updateMany({
      where: { id, photoUrl: previous },
      data: { photoUrl: next, updatedAt: new Date() },
    });
    if (result.count !== 1) return null;
    return this.db.familyMember.findFirst({ where: { id } });
  }

  async destroy(id: string): Promise<void> {
    await this.db.$transaction([
      this.db.emergencyContact.deleteMany({ where: { familyMemberId: id } }),
      this.db.financialAsset.updateMany({ where: { ownerMemberId: id }, data: { ownerMemberId: null } }),
      this.db.document.updateMany({ where: { ownerMemberId: id }, data: { ownerMemberId: null } }),
      this.db.assetNominee.updateMany({ where: { nomineeMemberId: id }, data: { nomineeMemberId: null } }),
      this.db.confidentialInstruction.updateMany({ where: { recipientMemberId: id }, data: { recipientMemberId: null } }),
      this.db.confidentialInstructionAudit.updateMany({ where: { performedForMemberId: id }, data: { performedForMemberId: null } }),
      this.db.familyMember.delete({ where: { id } }),
    ]);
  }

  softDelete(id: string): Promise<FamilyMember> {
    return this.db.familyMember.update({
      where: { id },
      data: {
        isDeleted: true,
        archivedAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  restore(id: string): Promise<FamilyMember> {
    return this.db.familyMember.update({
      where: { id },
      data: {
        isDeleted: false,
        archivedAt: null,
        updatedAt: new Date(),
      },
    });
  }

  countOwnedAssets(memberId: string): Promise<number> {
    return this.db.financialAsset.count({
      where: {
        ownerMemberId: memberId,
        ...activeAsset,
      },
    });
  }
}

export const memberRepository = new MemberRepository(prisma);
