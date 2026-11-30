import { Prisma, type Family, type FamilyMembership, type FamilyRole } from '@prisma/client';
import type {
  CreateFamilyInput,
  CreateMembershipInput,
  FamilyMembershipResponse,
  FamilyResponse,
  UpdateFamilyInput,
  UpdateMembershipInput,
} from '../dto/families.dto.js';
import { AppError } from '../exception/app-error.js';
import { FamilyRepository } from '../repository/families.repository.js';
import { UserRepository } from '../repository/user.repository.js';

const managers = new Set<FamilyRole>(['OWNER', 'ADMIN']);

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

  async listFamilies(actorId: string): Promise<FamilyResponse[]> {
    const families = await this.families.listForUser(actorId);
    return families.map(toFamily);
  }

  async createFamily(actorId: string, input: CreateFamilyInput): Promise<FamilyResponse> {
    const family = await this.families.createWithOwner(input.familyName.trim(), actorId, input.inactivityThresholdDays);
    return toFamily(family);
  }

  async checkIn(familyId: string, actorId: string): Promise<FamilyResponse> {
    await this.requireMembership(familyId, actorId);
    try {
      const family = await this.families.checkIn(familyId);
      return toFamily(family);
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
    await this.requireManager(familyId, actorId);
    try {
      const family = await this.families.update(familyId, {
        familyName: input.familyName?.trim(),
        inactivityThresholdDays: input.inactivityThresholdDays,
      });
      return toFamily(family);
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

  async addMembership(
    familyId: string,
    actorId: string,
    input: CreateMembershipInput,
  ): Promise<FamilyMembershipResponse> {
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
    this.assertCanGrant(actor.role, input.role);
    this.assertCanChange(actor.role, membership.role);
    if (membership.role === 'OWNER' && input.role !== 'OWNER') {
      await this.assertOwnerRemains(familyId);
    }

    const updated = await this.families.updateMembershipRole(membership.id, input.role);
    return toMembership(updated);
  }

  async removeMembership(familyId: string, membershipId: string, actorId: string): Promise<void> {
    const actor = await this.requireManager(familyId, actorId);
    const membership = await this.requireFamilyMembership(familyId, membershipId);
    this.assertCanChange(actor.role, membership.role);
    if (membership.role === 'OWNER') {
      await this.assertOwnerRemains(familyId);
    }
    await this.families.deleteMembership(membership.id);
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
    const membership = await this.requireMembership(familyId, userId);
    if (!managers.has(membership.role)) {
      throw new AppError(403, 'Forbidden', 'Owner or admin access is required');
    }
    return membership;
  }

  private async requireFamilyMembership(familyId: string, membershipId: string): Promise<FamilyMembership> {
    const membership = await this.families.findMembershipById(familyId, membershipId);
    if (!membership) {
      throw new AppError(404, 'Not Found', 'Membership not found');
    }
    return membership;
  }

  private assertCanGrant(actorRole: FamilyRole, role: FamilyRole): void {
    if (role === 'OWNER' && actorRole !== 'OWNER') {
      throw new AppError(403, 'Forbidden', 'Only an owner can assign the owner role');
    }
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
