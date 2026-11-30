import type { FamilyMember, PrismaClient, RelationshipType } from '@prisma/client';
import { prisma } from '../config/prisma.js';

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
};

export class MemberRepository {
  constructor(private readonly db: PrismaClient) {}

  listByFamily(familyId: string): Promise<FamilyMember[]> {
    return this.db.familyMember.findMany({
      where: { familyId, isDeleted: false },
      orderBy: { fullName: 'asc' },
    });
  }

  findActiveById(id: string): Promise<FamilyMember | null> {
    return this.db.familyMember.findFirst({
      where: { id, isDeleted: false },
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

  softDelete(id: string): Promise<FamilyMember> {
    return this.db.familyMember.update({
      where: { id },
      data: {
        isDeleted: true,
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
