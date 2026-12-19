import type { LegacyReleaseRule, PrismaClient } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import type { LegacyRuleWrite } from '../dto/legacy.dto.js';

export class LegacyRepository {
  constructor(private readonly db: PrismaClient) {}

  findByFamily(familyId: string): Promise<LegacyReleaseRule | null> {
    return this.db.legacyReleaseRule.findFirst({ where: { familyId } });
  }

  save(familyId: string, input: LegacyRuleWrite): Promise<LegacyReleaseRule> {
    const data = {
      inactivityDays: input.inactivityDays ?? null,
      requiredApprovals: input.requiredApprovals,
      ownerReleaseEnabled: input.ownerReleaseEnabled,
      status: input.status,
    };
    return this.db.legacyReleaseRule.findFirst({ where: { familyId } }).then((current) => {
      if (!current) {
        throw new Error('A personal Legacy plan is required');
      }
      return this.db.legacyReleaseRule.update({
        where: { id: current.id },
        data: { ...data, updatedAt: new Date() },
      });
    });
  }
}

export const legacyRepository = new LegacyRepository(prisma);
