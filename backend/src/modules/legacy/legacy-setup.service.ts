import { Prisma, type LegacySubjectType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { assertLegacyConfirmation, listPlanHelpers, recipientCatalog, type LegacyConfirmation } from './legacy-release.service.js';
import { assertPlanAuthor, planRuleKey } from './plan-author.js';

type SelectedItem = { subjectType: LegacySubjectType; subjectId: string };

export async function readPlanSetup(familyId: string, actorId: string) {
  await assertPlanAuthor(familyId, actorId);
  const setup = await prisma.legacyPlanSetup.findUnique({ where: { familyId_ownerUserId: { familyId, ownerUserId: actorId } } });
  const exclusions = await prisma.legacyItemExclusion.findMany({ where: { familyId, ownerUserId: actorId } });
  const catalog = await recipientCatalog(familyId, actorId);
  const rule = await prisma.legacyReleaseRule.findUnique({ where: planRuleKey(familyId, actorId) });
  const recipientCount = await prisma.legacyItemRecipient.count({ where: { familyId, createdByUserId: actorId } });
  const savedRule = Boolean(rule && rule.status !== 'DISABLED');
  const excluded = new Set(exclusions.map((row) => `${row.subjectType}:${row.subjectId}`));
  const remaining = catalog.items
    .filter((item) => item.recipients.length === 0 && !excluded.has(`${item.subjectType}:${item.subjectId}`))
    .map((item) => ({ subjectType: item.subjectType, subjectId: item.subjectId, title: item.title, category: item.category }));
  const preparedCount = catalog.items.filter((item) => item.recipients.length > 0).length;
  return {
    currentStep: setup?.currentStep ?? 1,
    confirmedAt: setup?.confirmedAt?.toISOString() ?? null,
    selectedItems: readSelected(setup?.selectedItems),
    exclusions: exclusions.map((row) => ({ subjectType: row.subjectType, subjectId: row.subjectId })),
    helperMemberIds: await readHelperMemberIds(familyId, actorId),
    ruleStatus: rule?.status ?? null,
    hasExistingPlan: Boolean(setup?.confirmedAt || savedRule || recipientCount > 0),
    completeness: {
      eligibleCount: catalog.items.length,
      preparedCount,
      remainingCount: remaining.length,
      remaining,
    },
  };
}

export async function savePlanSetup(familyId: string, actorId: string, input: { currentStep: number; selectedItems: SelectedItem[] }) {
  await assertPlanAuthor(familyId, actorId);
  const selectedItems = await ownedSelection(familyId, actorId, input.selectedItems);
  const saved = await prisma.legacyPlanSetup.upsert({
    where: { familyId_ownerUserId: { familyId, ownerUserId: actorId } },
    create: { familyId, ownerUserId: actorId, currentStep: input.currentStep, selectedItems, updatedAt: new Date() },
    update: { currentStep: input.currentStep, selectedItems, updatedAt: new Date() },
  });
  return { currentStep: saved.currentStep, selectedItems: readSelected(saved.selectedItems), confirmedAt: saved.confirmedAt?.toISOString() ?? null };
}

export async function saveExclusions(familyId: string, actorId: string, items: SelectedItem[]) {
  await assertPlanAuthor(familyId, actorId);
  const owned = await ownedSelection(familyId, actorId, items);
  await prisma.$transaction(async (tx) => {
    await tx.legacyItemExclusion.deleteMany({ where: { familyId, ownerUserId: actorId } });
    if (owned.length > 0) {
      await tx.legacyItemExclusion.createMany({
        data: owned.map((item) => ({ familyId, ownerUserId: actorId, subjectType: item.subjectType, subjectId: item.subjectId })),
      });
    }
  });
  return readPlanSetup(familyId, actorId);
}

export async function savePlanHelpers(familyId: string, actorId: string, memberIds: string[]) {
  await assertPlanAuthor(familyId, actorId);
  const unique = [...new Set(memberIds)];
  const members = unique.length === 0 ? [] : await prisma.familyMember.findMany({
    where: { familyId, id: { in: unique }, isDeleted: false },
    select: { id: true, userId: true, relationship: true, dateOfBirth: true, user: { select: { isDeleted: true } } },
  });
  if (members.length !== unique.length) throw new AppError(400, 'Bad Request', 'Each trusted helper must belong to this household');
  for (const member of members) {
    if (member.userId === actorId) throw new AppError(400, 'Bad Request', 'You cannot be your own trusted helper');
    if (!member.userId || member.user?.isDeleted) throw new AppError(400, 'Bad Request', 'A trusted helper needs their own account');
    if (isMinor(member)) throw new AppError(400, 'Bad Request', 'A child cannot be a trusted helper');
  }
  await prisma.$transaction(async (tx) => {
    await tx.legacyPlanHelper.deleteMany({ where: { familyId, ownerUserId: actorId } });
    if (unique.length > 0) {
      await tx.legacyPlanHelper.createMany({
        data: unique.map((memberId) => ({ familyId, ownerUserId: actorId, memberId })),
      });
    }
  });
  return readPlanSetup(familyId, actorId);
}

export async function confirmPlanSetup(familyId: string, actorId: string, confirmation: LegacyConfirmation) {
  await assertPlanAuthor(familyId, actorId);
  await assertLegacyConfirmation(actorId, confirmation, 'legacy-confirm');
  const rule = await prisma.legacyReleaseRule.findUnique({ where: planRuleKey(familyId, actorId) });
  if (!rule) {
    await prisma.legacyReleaseRule.create({
      data: { familyId, ownerUserId: actorId, inactivityDays: 10, requiredApprovals: 2, ownerReleaseEnabled: false, status: 'PAUSED' },
    });
  }
  const now = new Date();
  await prisma.legacyPlanSetup.upsert({
    where: { familyId_ownerUserId: { familyId, ownerUserId: actorId } },
    create: { familyId, ownerUserId: actorId, currentStep: 9, selectedItems: [], confirmedAt: now, updatedAt: now },
    update: { currentStep: 9, confirmedAt: now, updatedAt: now },
  });
  return readPlanSetup(familyId, actorId);
}

export async function activatePlanSetup(familyId: string, actorId: string, confirmation: LegacyConfirmation) {
  await assertPlanAuthor(familyId, actorId);
  await assertLegacyConfirmation(actorId, confirmation, 'legacy-activate');
  const membership = await prisma.familyMembership.findFirst({ where: { familyId, userId: actorId }, select: { id: true } });
  if (!membership) throw new AppError(403, 'Forbidden', 'Only a current household member can activate a Legacy plan');
  const rule = await prisma.legacyReleaseRule.findUnique({ where: planRuleKey(familyId, actorId) });
  if (!rule) throw new AppError(409, 'Conflict', 'Save and confirm the Legacy plan before activating it');
  if (rule.status === 'ACTIVE') return readPlanSetup(familyId, actorId);
  const setup = await prisma.legacyPlanSetup.findUnique({ where: { familyId_ownerUserId: { familyId, ownerUserId: actorId } } });
  if (!setup?.confirmedAt) throw new AppError(409, 'Conflict', 'Confirm the Legacy plan before activating it');
  if (!rule.inactivityDays || rule.inactivityDays <= 0) {
    throw new AppError(409, 'Conflict', 'Choose a check-in period before activating this plan');
  }
  if (rule.requiredApprovals < 2) {
    throw new AppError(409, 'Conflict', 'At least two trusted helpers must agree before this plan can be activated');
  }
  const held = await prisma.legacyVerificationCase.findFirst({
    where: { familyId, state: 'ON_HOLD', rule: { ownerUserId: actorId } },
    select: { id: true },
  });
  if (held) throw new AppError(409, 'Conflict', 'This plan cannot be activated while a dispute is still open');
  const helpers = await listPlanHelpers(familyId, actorId);
  if (helpers.length < 2 || helpers.length < rule.requiredApprovals) {
    throw new AppError(409, 'Conflict', 'Choose at least two eligible trusted helpers from this household');
  }
  const catalog = await recipientCatalog(familyId, actorId);
  const exclusions = await prisma.legacyItemExclusion.findMany({ where: { familyId, ownerUserId: actorId } });
  const excluded = new Set(exclusions.map((row) => `${row.subjectType}:${row.subjectId}`));
  const incomplete = catalog.items.some((item) => item.recipients.length === 0 && !excluded.has(`${item.subjectType}:${item.subjectId}`));
  if (incomplete) throw new AppError(409, 'Conflict', 'Finish choosing recipients or keep-private choices before activating this plan');
  const eligiblePeople = new Set(catalog.people.filter((person) => person.eligible).map((person) => person.memberId));
  const recipients = await prisma.legacyItemRecipient.findMany({
    where: { familyId, createdByUserId: actorId },
    select: { memberId: true },
  });
  if (recipients.some((row) => !eligiblePeople.has(row.memberId))) {
    throw new AppError(409, 'Conflict', 'Each recipient must be an eligible adult in this household');
  }
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.legacyReleaseRule.update({
      where: { id: rule.id },
      data: { status: 'ACTIVE', lastOwnerCheckInAt: now, updatedAt: now },
    });
    await tx.familyAuditEvent.create({
      data: {
        familyId,
        actorUserId: actorId,
        eventType: 'LegacyPlanActivated',
        message: 'The Legacy plan was activated. Nothing was released.',
      },
    });
  });
  return readPlanSetup(familyId, actorId);
}

async function readHelperMemberIds(familyId: string, actorId: string): Promise<string[]> {
  const saved = await prisma.legacyPlanHelper.findMany({ where: { familyId, ownerUserId: actorId }, select: { memberId: true } });
  if (saved.length > 0) return saved.map((row) => row.memberId);
  const household = await prisma.familyMembership.findFirst({ where: { familyId, role: 'OWNER' }, select: { userId: true } });
  if (household?.userId !== actorId) return [];
  const helpers = await prisma.familyMember.findMany({
    where: { familyId, isDeleted: false, isExecutor: true, userId: { not: null } },
    select: { id: true, userId: true },
  });
  return helpers.filter((member) => member.userId !== actorId).map((member) => member.id);
}

async function ownedSelection(familyId: string, actorId: string, items: SelectedItem[]): Promise<SelectedItem[]> {
  const catalog = await recipientCatalog(familyId, actorId);
  const allowed = new Set(catalog.items.map((item) => `${item.subjectType}:${item.subjectId}`));
  const unique = new Map<string, SelectedItem>();
  for (const item of items) {
    const key = `${item.subjectType}:${item.subjectId}`;
    if (!allowed.has(key)) throw new AppError(400, 'Bad Request', 'Each selected item must be one of your private Legacy records');
    unique.set(key, item);
  }
  return [...unique.values()];
}

function readSelected(value: Prisma.JsonValue | undefined): SelectedItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return [];
    const subjectType = 'subjectType' in row ? row.subjectType : null;
    const subjectId = 'subjectId' in row ? row.subjectId : null;
    if ((subjectType === 'DOCUMENT' || subjectType === 'ASSET' || subjectType === 'CONFIDENTIAL') && typeof subjectId === 'string') {
      return [{ subjectType, subjectId }];
    }
    return [];
  });
}

function isMinor(member: { relationship: string; dateOfBirth: Date | null }): boolean {
  if (member.dateOfBirth) {
    const today = new Date();
    let age = today.getUTCFullYear() - member.dateOfBirth.getUTCFullYear();
    const month = today.getUTCMonth() - member.dateOfBirth.getUTCMonth();
    if (month < 0 || (month === 0 && today.getUTCDate() < member.dateOfBirth.getUTCDate())) age -= 1;
    return age < 18;
  }
  return member.relationship === 'CHILD';
}
