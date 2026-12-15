import { Prisma, type LegacyReleaseRule } from '@prisma/client';
import { AppError } from '../../utils/app-error.js';
import type { FamilyService } from '../families/family.service.js';
import { recordActivity } from '../notifications/activity.js';
import type { LegacyRuleResponse, LegacyRuleWrite } from './legacy.types.js';
import type { LegacyRepository } from './legacy.repository.js';

export class LegacyService {
  constructor(
    private readonly legacy: LegacyRepository,
    private readonly families: FamilyService,
  ) {}

  async get(familyId: string, actorId: string): Promise<LegacyRuleResponse> {
    await this.families.authorizeMember(familyId, actorId);
    const rule = await this.legacy.findByFamily(familyId);
    if (!rule) throw new AppError(404, 'Not Found', 'Legacy release rule not found');
    return toRule(rule);
  }

  async save(familyId: string, actorId: string, input: LegacyRuleWrite): Promise<LegacyRuleResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const saved = toRule(await this.legacy.save(familyId, input));
    await recordActivity({
      familyId,
      actorId,
      title: 'Sharing preferences updated',
      message: 'Sharing preferences were saved.',
      notificationType: 'ACCESS',
      relatedEntityType: 'legacy_rule',
      relatedEntityId: saved.id,
    });
    return saved;
  }

  async list(familyId: string, actorId: string): Promise<LegacyRuleResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    return (await this.legacy.list(familyId)).map(toRule);
  }

  async create(familyId: string, actorId: string, input: LegacyRuleWrite): Promise<LegacyRuleResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    try {
      const saved = toRule(await this.legacy.create(familyId, input));
      await recordActivity({
        familyId,
        actorId,
        title: 'Sharing preferences added',
        message: 'Sharing preferences were added.',
        notificationType: 'ACCESS',
        relatedEntityType: 'legacy_rule',
        relatedEntityId: saved.id,
      });
      return saved;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AppError(409, 'Conflict', 'This family already has a legacy release rule');
      }
      throw error;
    }
  }

  async update(familyId: string, ruleId: string, actorId: string, input: Partial<LegacyRuleWrite>): Promise<LegacyRuleResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const current = await this.requireRule(familyId, ruleId);
    const saved = toRule(await this.legacy.update(current.id, input));
    await recordActivity({
      familyId,
      actorId,
      title: 'Sharing preferences updated',
      message: 'Sharing preferences were updated.',
      notificationType: 'ACCESS',
      relatedEntityType: 'legacy_rule',
      relatedEntityId: saved.id,
    });
    return saved;
  }

  async remove(familyId: string, ruleId: string, actorId: string): Promise<void> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const current = await this.requireRule(familyId, ruleId);
    await this.legacy.remove(current.id);
    await recordActivity({
      familyId,
      actorId,
      title: 'Sharing preferences removed',
      message: 'Sharing preferences were removed.',
      notificationType: 'ACCESS',
      relatedEntityType: 'legacy_rule',
      relatedEntityId: current.id,
    });
  }

  private async requireRule(familyId: string, ruleId: string): Promise<LegacyReleaseRule> {
    const rule = await this.legacy.findInFamily(familyId, ruleId);
    if (!rule) throw new AppError(404, 'Not Found', 'Legacy release rule not found');
    return rule;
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
