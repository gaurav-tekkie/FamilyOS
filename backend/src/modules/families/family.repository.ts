import type { Family, FamilyMembership, FamilyRole, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

export type UpdateFamilyData = {
  familyName?: string;
  inactivityThresholdDays?: number;
};

export type CreateMembershipData = {
  familyId: string;
  userId: string;
  role: FamilyRole;
};

export class FamilyRepository {
  constructor(private readonly db: PrismaClient) {}

  findById(id: string): Promise<Family | null> {
    return this.db.family.findUnique({ where: { id } });
  }

  listForUser(userId: string): Promise<Family[]> {
    return this.db.family.findMany({
      where: { memberships: { some: { userId } } },
      orderBy: { familyName: 'asc' },
    });
  }

  findPrimaryMembership(userId: string): Promise<Prisma.FamilyMembershipGetPayload<{ include: { family: true } }> | null> {
    return this.db.familyMembership.findFirst({
      where: { userId },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
      include: { family: true },
    });
  }

  createWithOwner(familyName: string, userId: string, inactivityThresholdDays?: number): Promise<Family> {
    return this.db.family.create({
      data: {
        familyName,
        inactivityThresholdDays: inactivityThresholdDays ?? 180,
        memberships: {
          create: { userId, role: 'OWNER' },
        },
      },
    });
  }

  checkIn(id: string): Promise<Family> {
    return this.db.family.update({
      where: { id },
      data: {
        lastCheckInAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  update(id: string, data: UpdateFamilyData): Promise<Family> {
    return this.db.family.update({
      where: { id },
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });
  }

  findMembership(familyId: string, userId: string): Promise<FamilyMembership | null> {
    return this.db.familyMembership.findUnique({
      where: { familyId_userId: { familyId, userId } },
    });
  }

  listMemberships(familyId: string): Promise<FamilyMembership[]> {
    return this.db.familyMembership.findMany({
      where: { familyId },
      orderBy: { joinedAt: 'asc' },
    });
  }

  findMembershipById(familyId: string, membershipId: string): Promise<FamilyMembership | null> {
    return this.db.familyMembership.findFirst({
      where: { id: membershipId, familyId },
    });
  }

  createMembership(data: CreateMembershipData): Promise<FamilyMembership> {
    return this.db.familyMembership.create({ data });
  }

  updateMembershipRole(id: string, role: FamilyRole): Promise<FamilyMembership> {
    return this.db.familyMembership.update({
      where: { id },
      data: { role },
    });
  }

  deleteMembership(id: string): Promise<FamilyMembership> {
    return this.db.familyMembership.delete({ where: { id } });
  }

  countRole(familyId: string, role: FamilyRole): Promise<number> {
    return this.db.familyMembership.count({ where: { familyId, role } });
  }
}

export const familyRepository = new FamilyRepository(prisma);
