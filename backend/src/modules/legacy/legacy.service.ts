import { Prisma, type LegacyReleaseRule } from '@prisma/client';
import { AppError } from '../../utils/app-error.js';
import type { FamilyService } from '../families/family.service.js';
import { recordActivity } from '../notifications/activity.js';
import type { LegacyRuleResponse, LegacyRuleWrite } from './legacy.types.js';
import { pauseOpenVerification } from './legacy-release.service.js';
import { assertPlanAuthor } from './plan-author.js';
import type { LegacyRepository } from './legacy.repository.js';

export class LegacyService {
  constructor(
    private readonly legacy: LegacyRepository,
    private readonly families: FamilyService,
  ) {}

  async get(familyId: string, actorId: string): Promise<LegacyRuleResponse> {
    await this.families.authorizeMember(familyId, actorId);
    await assertPlanAuthor(familyId, actorId);
    const rule = await this.legacy.findOwn(familyId, actorId);
    if (!rule) throw new AppError(404, 'Not Found', 'Legacy release rule not found');
    return toRule(rule);
  }

  async save(familyId: string, actorId: string, input: LegacyRuleWrite): Promise<LegacyRuleResponse> {
    await this.families.authorizeMember(familyId, actorId);
    await assertPlanAuthor(familyId, actorId);
    const current = await this.legacy.findOwn(familyId, actorId);
    const saved = toRule(await this.legacy.save(familyId, actorId, writableRule(input, current?.status ?? null)));
    if (saved.status !== 'ACTIVE') await pauseOpenVerification(familyId, actorId);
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
    return (await this.legacy.listOwn(familyId, actorId)).map(toRule);
  }

  async create(familyId: string, actorId: string, input: LegacyRuleWrite): Promise<LegacyRuleResponse> {
    await this.families.authorizeMember(familyId, actorId);
    await assertPlanAuthor(familyId, actorId);
    try {
      const saved = toRule(await this.legacy.create(familyId, actorId, writableRule(input, null)));
      if (saved.status !== 'ACTIVE') await pauseOpenVerification(familyId, actorId);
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
        throw new AppError(409, 'Conflict', 'You already have a Legacy plan');
      }
      throw error;
    }
  }

  async update(familyId: string, ruleId: string, actorId: string, input: Partial<LegacyRuleWrite>): Promise<LegacyRuleResponse> {
    await this.families.authorizeMember(familyId, actorId);
    await assertPlanAuthor(familyId, actorId);
    const current = await this.requireOwnRule(familyId, ruleId, actorId);
    const saved = toRule(await this.legacy.update(current.id, writableRule(input, current.status)));
    if (saved.status !== 'ACTIVE') await pauseOpenVerification(familyId, actorId);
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
    await this.families.authorizeMember(familyId, actorId);
    await assertPlanAuthor(familyId, actorId);
    const current = await this.requireOwnRule(familyId, ruleId, actorId);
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

  private async requireOwnRule(familyId: string, ruleId: string, actorId: string): Promise<LegacyReleaseRule> {
    const rule = await this.legacy.findInFamily(familyId, ruleId);
    if (!rule || rule.ownerUserId !== actorId) throw new AppError(404, 'Not Found', 'Legacy release rule not found');
    return rule;
  }
}

function writableRule<T extends Partial<LegacyRuleWrite>>(input: T, currentStatus: LegacyRuleWrite['status'] | null): T {
  if (input.status !== 'ACTIVE') return input;
  if (currentStatus === 'ACTIVE') return input;
  if (currentStatus == null) return { ...input, status: 'PAUSED' };
  throw new AppError(409, 'Conflict', 'Activate this Legacy plan with your password after setup is complete');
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
