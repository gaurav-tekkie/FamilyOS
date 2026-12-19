import type { LegacyReleaseRule, PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import type { LegacyRuleWrite } from './legacy.types.js';

export class LegacyRepository {
  constructor(private readonly db: PrismaClient) {}

  findOwn(familyId: string, ownerUserId: string): Promise<LegacyReleaseRule | null> {
    return this.db.legacyReleaseRule.findUnique({ where: { familyId_ownerUserId: { familyId, ownerUserId } } });
  }

  listOwn(familyId: string, ownerUserId: string): Promise<LegacyReleaseRule[]> {
    return this.db.legacyReleaseRule.findMany({ where: { familyId, ownerUserId }, orderBy: { createdAt: 'desc' } });
  }

  findInFamily(familyId: string, id: string): Promise<LegacyReleaseRule | null> {
    return this.db.legacyReleaseRule.findFirst({ where: { id, familyId } });
  }

  save(familyId: string, ownerUserId: string, input: LegacyRuleWrite): Promise<LegacyReleaseRule> {
    const data = {
      inactivityDays: input.inactivityDays ?? null,
      requiredApprovals: input.requiredApprovals,
      ownerReleaseEnabled: input.ownerReleaseEnabled,
      status: input.status,
    };
    return this.db.legacyReleaseRule.upsert({
      where: { familyId_ownerUserId: { familyId, ownerUserId } },
      create: { familyId, ownerUserId, ...data },
      update: { ...data, updatedAt: new Date() },
    });
  }

  create(familyId: string, ownerUserId: string, input: LegacyRuleWrite): Promise<LegacyReleaseRule> {
    return this.db.legacyReleaseRule.create({
      data: {
        familyId,
        ownerUserId,
        inactivityDays: input.inactivityDays ?? null,
        requiredApprovals: input.requiredApprovals,
        ownerReleaseEnabled: input.ownerReleaseEnabled,
        status: input.status,
      },
    });
  }

  update(id: string, input: Partial<LegacyRuleWrite>): Promise<LegacyReleaseRule> {
    return this.db.legacyReleaseRule.update({
      where: { id },
      data: {
        ...(input.inactivityDays !== undefined ? { inactivityDays: input.inactivityDays } : {}),
        ...(input.requiredApprovals !== undefined ? { requiredApprovals: input.requiredApprovals } : {}),
        ...(input.ownerReleaseEnabled !== undefined ? { ownerReleaseEnabled: input.ownerReleaseEnabled } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
        updatedAt: new Date(),
      },
    });
  }

  remove(id: string): Promise<LegacyReleaseRule> {
    return this.db.legacyReleaseRule.delete({ where: { id } });
  }
}

export const legacyRepository = new LegacyRepository(prisma);
