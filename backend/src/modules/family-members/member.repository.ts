import type { FamilyMember, PrismaClient, RelationshipType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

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
        updatedAt: new Date(),
      },
    });
  }

  restore(id: string): Promise<FamilyMember> {
    return this.db.familyMember.update({
      where: { id },
      data: {
        isDeleted: false,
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
