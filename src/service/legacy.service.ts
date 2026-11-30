import type { LegacyReleaseRule } from '@prisma/client';
import type { LegacyRuleResponse, LegacyRuleWrite } from '../dto/legacy.dto.js';
import { AppError } from '../exception/app-error.js';
import { LegacyRepository } from '../repository/legacy.repository.js';
import { FamilyService } from './families.service.js';

export class LegacyService {
  constructor(
    private readonly legacy: LegacyRepository,
    private readonly families: FamilyService,
  ) {}

  async get(familyId: string, actorId: string): Promise<LegacyRuleResponse> {
    await this.families.authorizeMember(familyId, actorId);
    const rule = await this.legacy.findByFamily(familyId);
    if (!rule) {
      throw new AppError(404, 'Not Found', 'Legacy release rule not found');
    }
    return toRule(rule);
  }

  async save(familyId: string, actorId: string, input: LegacyRuleWrite): Promise<LegacyRuleResponse> {
    await this.families.authorizeManager(familyId, actorId);
    return toRule(await this.legacy.save(familyId, input));
  }
}

function toRule(rule: LegacyReleaseRule): LegacyRuleResponse {
  return {
    id: rule.id,
    familyId: rule.familyId,
    inactivityDays: rule.inactivityDays,
    requiredApprovals: rule.requiredApprovals,
    ownerReleaseEnabled: rule.ownerReleaseEnabled,
    status: rule.status,
    createdAt: rule.createdAt.toISOString(),
    updatedAt: rule.updatedAt.toISOString(),
  };
}
