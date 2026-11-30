import type { LegacyReleaseRule, PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import type { LegacyRuleWrite } from './legacy.types.js';

export class LegacyRepository {
  constructor(private readonly db: PrismaClient) {}

  findByFamily(familyId: string): Promise<LegacyReleaseRule | null> {
    return this.db.legacyReleaseRule.findUnique({ where: { familyId } });
  }

  list(familyId: string): Promise<LegacyReleaseRule[]> {
    return this.db.legacyReleaseRule.findMany({ where: { familyId }, orderBy: { createdAt: 'desc' } });
  }

  findInFamily(familyId: string, id: string): Promise<LegacyReleaseRule | null> {
    return this.db.legacyReleaseRule.findFirst({ where: { id, familyId } });
  }

  save(familyId: string, input: LegacyRuleWrite): Promise<LegacyReleaseRule> {
    const data = {
      inactivityDays: input.inactivityDays ?? null,
      requiredApprovals: input.requiredApprovals,
      ownerReleaseEnabled: input.ownerReleaseEnabled,
      status: input.status,
    };
    return this.db.legacyReleaseRule.upsert({
      where: { familyId },
      create: { familyId, ...data },
      update: { ...data, updatedAt: new Date() },
    });
  }

  create(familyId: string, input: LegacyRuleWrite): Promise<LegacyReleaseRule> {
    return this.db.legacyReleaseRule.create({
      data: {
        familyId,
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
