import bcrypt from 'bcryptjs';
import { Prisma, type LegacyReleaseRule, type LegacySubjectType } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { deviceLoginRepository } from '../auth/device-login.repository.js';
import { userRepository } from '../auth/user.repository.js';
import { assertPlanAuthor, canPrepareLegacyPlan, planRuleKey } from './plan-author.js';
import { legacyActionNow, simulatedOwnerContactConfirmed } from './legacy-simulation.guard.js';

const OPEN_STATES = ['GRACE_PERIOD', 'AWAITING_HELPER_APPROVAL', 'FINAL_NOTICE', 'ON_HOLD'] as const;
const DAY_MS = 24 * 60 * 60 * 1000;
const GRACE_MS = 72 * 60 * 60 * 1000;
const FINAL_MS = 48 * 60 * 60 * 1000;
const REQUEST_MS = 7 * DAY_MS;
const LOCK_KEY = 481516234;
const MIN_VERIFIED_HELPERS = 2;
const CONTACT_CHANNEL = 'IN_APP';
const OWNER_CONTACT_HOLD = 'Owner contact could not be confirmed';

const COPY = {
  grace: 'Your Legacy plan needs a check-in. Nothing has been shared.',
  helpers: 'Please sign in and confirm a Legacy check-in. No documents are included in this message.',
  finalNotice: 'Trusted helpers have confirmed. You can still check in during the next two days. Nothing has been shared yet.',
  releasedOwner: 'Designated Legacy items are now available to the people you chose.',
  releasedRecipient: 'An item prepared for you in Legacy is now available. Sign in to view it.',
  cancelledOwner: 'Check-in saved. The pending Legacy verification was cancelled. Nothing was shared.',
  cancelledHelper: 'The Legacy verification request was cancelled. Nothing was shared.',
  hold: 'Legacy verification is on hold. Nothing has been shared.',
} as const;

type Tx = Prisma.TransactionClient;
type OpenState = (typeof OPEN_STATES)[number];

const attempts = new Map<string, number[]>();

export function legacyAutomationEnabled(): boolean {
  return process.env.LEGACY_RELEASE_AUTOMATION === 'true';
}

export async function evaluateLegacyReleases(now = new Date(), options?: { enabled?: boolean; familyId?: string }): Promise<number> {
  const enabled = options?.enabled ?? legacyAutomationEnabled();
  if (!enabled) return 0;
  const rules = await prisma.legacyReleaseRule.findMany({
    where: {
      status: 'ACTIVE',
      inactivityDays: { gt: 0 },
      ...(options?.familyId ? { familyId: options.familyId } : {}),
    },
  });
  for (const rule of rules) {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
      const current = await tx.legacyReleaseRule.findUnique({ where: { id: rule.id } });
      if (!current || current.status !== 'ACTIVE' || !current.inactivityDays || current.inactivityDays <= 0) return;
      if (!(await authorStillInHousehold(tx, current.familyId, current.ownerUserId))) return;
      await advanceRule(tx, current, now);
    });
  }
  return rules.length;
}

export async function recordOwnerCheckIn(familyId: string, actorId: string, now?: Date): Promise<void> {
  const at = now ?? await legacyActionNow(familyId);
  if (!(await canPrepareLegacyPlan(familyId, actorId))) return;
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
    const rule = await tx.legacyReleaseRule.findUnique({ where: planRuleKey(familyId, actorId) });
    if (!rule || rule.status !== 'ACTIVE') return;
    const open = await openCase(tx, familyId, actorId);
    if (open) return;
    await tx.legacyReleaseRule.update({
      where: { id: rule.id },
      data: { lastOwnerCheckInAt: at, updatedAt: at },
    });
  });
}

export async function confirmOwnerCheckIn(familyId: string, actorId: string, password: string | undefined, now = new Date()): Promise<void> {
  await assertPlanAuthor(familyId, actorId);
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
    const open = await openCase(tx, familyId, actorId);
    if (open) await assertPassword(actorId, password, 'legacy-check-in');
    await tx.legacyReleaseRule.updateMany({ where: { familyId, ownerUserId: actorId }, data: { lastOwnerCheckInAt: now, updatedAt: now } });
    if (open) await cancelCase(tx, open.id, actorId, now, 'OWNER_CHECK_IN');
  });
}

export type LegacyConfirmation = {
  password?: string;
  deviceToken?: string;
};

export async function deleteLegacyPlan(familyId: string, actorId: string, confirmation: LegacyConfirmation | string | undefined, now = new Date()): Promise<void> {
  await assertPlanAuthor(familyId, actorId);
  await assertLegacyConfirmation(actorId, confirmation, 'legacy-delete-plan');
  const setup = await prisma.legacyPlanSetup.findUnique({ where: { familyId_ownerUserId: { familyId, ownerUserId: actorId } } });
  const rule = await prisma.legacyReleaseRule.findUnique({ where: planRuleKey(familyId, actorId) });
  const recipientCount = await prisma.legacyItemRecipient.count({ where: { familyId, createdByUserId: actorId } });
  const saved = Boolean(setup?.confirmedAt || (rule && rule.status !== 'DISABLED') || recipientCount > 0);
  if (!saved) throw new AppError(409, 'Conflict', 'Save the Legacy plan before deleting it');
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
    const open = await openCase(tx, familyId, actorId);
    if (open) await cancelCase(tx, open.id, actorId, now, 'PLAN_DELETED');
    await tx.legacyReleaseGrant.updateMany({
      where: { familyId, revokedAt: null, case: { rule: { ownerUserId: actorId } } },
      data: { revokedAt: now },
    });
    await tx.legacyItemRecipient.deleteMany({ where: { familyId, createdByUserId: actorId } });
    await tx.legacyItemExclusion.deleteMany({ where: { familyId, ownerUserId: actorId } });
    await tx.legacyPlanSetup.deleteMany({ where: { familyId, ownerUserId: actorId } });
    await tx.legacyPlanHelper.deleteMany({ where: { familyId, ownerUserId: actorId } });
    await tx.legacyReleaseRule.updateMany({ where: { familyId, ownerUserId: actorId }, data: { status: 'DISABLED', updatedAt: now } });
    await tx.confidentialInstruction.updateMany({
      where: { familyId, createdByUserId: actorId, isReleased: true },
      data: { isReleased: false, releasedAt: null, updatedAt: now },
    });
  });
}

export async function cancelVerification(familyId: string, actorId: string, password: string | undefined, now = new Date()): Promise<void> {
  await assertPlanAuthor(familyId, actorId);
  await assertPassword(actorId, password, 'legacy-cancel');
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
    const open = await openCase(tx, familyId, actorId);
    if (!open) throw new AppError(409, 'Conflict', 'There is no pending Legacy verification');
    await tx.legacyReleaseRule.updateMany({ where: { familyId, ownerUserId: actorId }, data: { lastOwnerCheckInAt: now, updatedAt: now } });
    await cancelCase(tx, open.id, actorId, now, 'OWNER_CANCELLED');
  });
}

export async function respondToRequest(
  familyId: string,
  actorId: string,
  requestId: string,
  decision: 'APPROVE' | 'DISPUTE',
  password: string | undefined,
  now = new Date(),
): Promise<void> {
  await assertPassword(actorId, password, 'legacy-respond');
  const existing = await prisma.legacyVerificationRequest.findFirst({
    where: { id: requestId, helperUserId: actorId, case: { familyId } },
  });
  if (!existing) throw new AppError(404, 'Not Found', 'Verification request not found');
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
    const request = await tx.legacyVerificationRequest.findFirst({
      where: { id: requestId, helperUserId: actorId, case: { familyId } },
    });
    if (!request) throw new AppError(404, 'Not Found', 'Verification request not found');
    const current = await tx.legacyVerificationCase.findUnique({ where: { id: request.caseId }, include: { rule: { select: { ownerUserId: true } } } });
    if (!current) throw new AppError(409, 'Conflict', 'This verification request is no longer open');
    const helper = await eligibleHelper(tx, familyId, actorId, current.rule.ownerUserId);
    if (!helper) throw new AppError(403, 'Forbidden', 'Only an assigned trusted helper can respond');
    if (decision === 'DISPUTE') {
      await disputeRequest(tx, current, request.id, request.status, request.expiresAt, familyId, actorId, now);
      return;
    }
    if (current.state !== 'AWAITING_HELPER_APPROVAL') {
      throw new AppError(409, 'Conflict', 'This verification request is no longer open');
    }
    if (request.status !== 'PENDING') throw new AppError(409, 'Conflict', 'This verification request was already answered');
    if (request.expiresAt <= now) {
      await tx.legacyVerificationRequest.updateMany({ where: { id: request.id, status: 'PENDING' }, data: { status: 'EXPIRED' } });
      throw new AppError(409, 'Conflict', 'This verification request has expired');
    }
    await tx.legacyVerificationRequest.update({
      where: { id: request.id },
      data: { status: 'APPROVED', respondedAt: now, authenticatedAt: now },
    });
    await notifyOnce(tx, current.id, familyId, current.rule.ownerUserId, 'APPROVAL', `legacy-approval:${actorId}`, 'A trusted helper confirmed the Legacy check-in. Nothing has been shared yet.', actorId, now);
  });
}

export type DisputeCorrectionView = {
  id: string;
  caseId: string;
  requestId: string;
  status: string;
  reportedAt: string;
  reviewOutcome: string | null;
  caseState: string;
  caseResumed: false;
  grantsCreated: false;
};

export async function reportAccidentalDispute(
  familyId: string,
  actorId: string,
  requestId: string,
  password: string | undefined,
  now = new Date(),
): Promise<DisputeCorrectionView> {
  await assertPassword(actorId, password, 'legacy-dispute-correction');
  const request = await prisma.legacyVerificationRequest.findFirst({
    where: { id: requestId, case: { familyId } },
    include: { case: { select: { id: true, state: true, familyId: true } } },
  });
  if (!request || request.helperUserId !== actorId) throw new AppError(404, 'Not Found', 'Verification request not found');
  if (request.status !== 'DISPUTED') throw new AppError(409, 'Conflict', 'Only the recorded dispute can be reported as a mistake');
  const existing = await prisma.legacyDisputeCorrection.findUnique({ where: { requestId } });
  if (existing) {
    if (existing.helperUserId !== actorId) throw new AppError(403, 'Forbidden', 'Only the helper who raised the concern can report a mistake');
    return correctionView(existing, request.case.state);
  }
  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
    const current = await tx.legacyVerificationRequest.findFirst({
      where: { id: requestId, helperUserId: actorId, status: 'DISPUTED', case: { familyId } },
      include: { case: { select: { id: true, state: true } } },
    });
    if (!current) throw new AppError(409, 'Conflict', 'This dispute is no longer available');
    const saved = await tx.legacyDisputeCorrection.create({
      data: {
        familyId,
        caseId: current.caseId,
        requestId,
        helperUserId: actorId,
        disputedAt: current.respondedAt ?? current.createdAt,
        reportedAt: now,
        status: 'MISTAKE_REPORTED',
        updatedAt: now,
      },
    });
    await tx.legacyReleaseEvent.create({
      data: {
        caseId: current.caseId,
        familyId,
        actorUserId: actorId,
        eventType: 'DISPUTE_MISTAKE_REPORTED',
        message: 'A trusted helper reported that the concern may have been accidental. The verification remains paused.',
        dedupeKey: `${current.caseId}:dispute-mistake:${requestId}`,
      },
    });
    return { saved, state: current.case.state };
  });
  return correctionView(created.saved, created.state);
}

export async function rejectUnauthorizedDisputeReview(
  familyId: string,
  actorId: string,
  correctionId: string,
  password: string | undefined,
): Promise<never> {
  await assertPassword(actorId, password, 'legacy-dispute-review');
  const correction = await prisma.legacyDisputeCorrection.findFirst({
    where: { id: correctionId, familyId },
    select: { id: true, caseId: true, status: true },
  });
  if (!correction) throw new AppError(404, 'Not Found', 'Dispute correction not found');
  const membership = await prisma.familyMembership.findFirst({ where: { familyId, userId: actorId }, select: { id: true } });
  if (!membership) throw new AppError(404, 'Not Found', 'Dispute correction not found');
  await prisma.legacyReleaseEvent.create({
    data: {
      caseId: correction.caseId,
      familyId,
      actorUserId: actorId,
      eventType: 'DISPUTE_REVIEW_REJECTED',
      message: 'An unauthorized dispute review was rejected. The verification remains paused.',
      dedupeKey: `${correction.caseId}:dispute-review-rejected:${actorId}:${correction.id}:${Date.now()}`,
    },
  });
  throw new AppError(403, 'Forbidden', 'Dispute review is not authorized');
}

export async function replaceRecipients(
  familyId: string,
  actorId: string,
  subjectType: LegacySubjectType,
  subjectId: string,
  memberIds: string[],
  password: string | undefined,
): Promise<void> {
  await replaceRecipientBatch(familyId, actorId, [{ subjectType, subjectId, memberIds }], password);
}

export async function replaceRecipientBatch(
  familyId: string,
  actorId: string,
  items: { subjectType: LegacySubjectType; subjectId: string; memberIds: string[] }[],
  confirmation: LegacyConfirmation | string | undefined,
): Promise<void> {
  await assertPlanAuthor(familyId, actorId);
  await assertLegacyConfirmation(actorId, confirmation, 'legacy-recipients');
  if (items.length === 0) throw new AppError(400, 'Bad Request', 'Choose recipients for at least one item');
  const prepared: { subjectType: LegacySubjectType; subjectId: string; memberIds: string[] }[] = [];
  const roster = await householdRoster(familyId);
  for (const item of items) {
    const unique = [...new Set(item.memberIds)];
    const bundle = await recipientBundle(familyId, actorId, item.subjectType, item.subjectId);
    await assertPreparableRecord(familyId, actorId, bundle.subjectType, bundle.subjectId);
    for (const memberId of unique) {
      const member = roster.find((person) => person.id === memberId);
      const reason = member ? recipientBlock(member, actorId) : 'Each recipient must belong to this household';
      if (reason) throw new AppError(400, 'Bad Request', reason);
    }
    prepared.push({ subjectType: bundle.subjectType, subjectId: bundle.subjectId, memberIds: unique });
  }
  for (const item of prepared) {
    await writeRecipients(familyId, actorId, item.subjectType, item.subjectId, item.memberIds);
  }
}

async function writeRecipients(
  familyId: string,
  actorId: string,
  subjectType: LegacySubjectType,
  subjectId: string,
  unique: string[],
): Promise<void> {
  const bundle = await recipientBundle(familyId, actorId, subjectType, subjectId);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
    const linkedDocuments = bundle.documentIds.length === 0 ? [] : await tx.document.findMany({
      where: { id: { in: bundle.documentIds }, familyId, createdByUserId: actorId, OR: [{ isDeleted: false }, { isDeleted: null }] },
      select: { id: true },
    });
    const linkedIds = linkedDocuments.map((document) => document.id);
    const previous = await tx.legacyItemRecipient.findMany({
      where: {
        familyId,
        OR: [
          { subjectType: bundle.subjectType, subjectId: bundle.subjectId },
          ...(linkedIds.length > 0 ? [{ subjectType: 'DOCUMENT' as const, subjectId: { in: linkedIds } }] : []),
        ],
      },
      select: { memberId: true },
    });
    const removed = [...new Set(previous.map((row) => row.memberId))].filter((memberId) => !unique.includes(memberId));
    if (removed.length > 0) {
      await tx.legacyReleaseGrant.updateMany({
        where: {
          familyId,
          recipientMemberId: { in: removed },
          revokedAt: null,
          OR: [
            { subjectType: bundle.subjectType, subjectId: bundle.subjectId },
            ...(linkedIds.length > 0 ? [{ subjectType: 'DOCUMENT' as const, subjectId: { in: linkedIds } }] : []),
          ],
        },
        data: { revokedAt: now },
      });
    }
    await tx.legacyItemRecipient.deleteMany({
      where: {
        familyId,
        OR: [
          { subjectType: bundle.subjectType, subjectId: bundle.subjectId },
          ...(linkedIds.length > 0 ? [{ subjectType: 'DOCUMENT' as const, subjectId: { in: linkedIds } }] : []),
        ],
      },
    });
    if (unique.length > 0) {
      await tx.legacyItemRecipient.createMany({
        data: unique.map((memberId) => ({ familyId, subjectType: bundle.subjectType, subjectId: bundle.subjectId, memberId, createdByUserId: actorId })),
      });
    }
    if (bundle.subjectType === 'CONFIDENTIAL') {
      const remainingGrants = await tx.legacyReleaseGrant.count({
        where: { familyId, subjectType: 'CONFIDENTIAL', subjectId, revokedAt: null },
      });
      await tx.confidentialInstruction.updateMany({
        where: { id: subjectId, familyId, createdByUserId: actorId },
        data: {
          recipientMemberId: unique[0] ?? null,
          ...(remainingGrants === 0 ? { isReleased: false, releasedAt: null } : {}),
          updatedAt: now,
        },
      });
    }
    const open = await openCase(tx, familyId, actorId);
    if (open) {
      await notifyOnce(
        tx,
        open.id,
        familyId,
        actorId,
        'RECIPIENTS_CHANGED',
        'legacy-recipients-changed',
        'The people chosen for a Legacy item changed. This check-in still uses the earlier list. Nothing was shared.',
        actorId,
        now,
      );
    }
  });
}

export async function recipientCatalog(familyId: string, actorId: string) {
  if (!(await canPrepareLegacyPlan(familyId, actorId))) {
    return { canManage: false, summary: '', items: [], people: [], unavailableItems: [] };
  }
  const roster = await householdRoster(familyId);
  const people = roster
    .filter((member) => member.userId !== actorId)
    .map((member) => {
      const reason = recipientBlock(member, actorId);
      return {
        memberId: member.id,
        name: member.fullName,
        relationship: relationshipLabel(member.relationship),
        eligible: reason == null,
        unavailableReason: reason,
      };
    });
  const [documents, assets, attachedFiles, notes, assignments, grants, latestCase, open] = await Promise.all([
    prisma.document.findMany({
      where: { familyId, createdByUserId: actorId, assetId: null, OR: [{ isDeleted: false }, { isDeleted: null }] },
      select: { id: true, fileName: true, visibility: true, documentType: true },
      orderBy: { uploadedAt: 'desc' },
    }),
    prisma.financialAsset.findMany({
      where: { familyId, createdByUserId: actorId, OR: [{ isDeleted: false }, { isDeleted: null }] },
      select: { id: true, assetName: true, visibility: true, assetType: true },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.document.findMany({
      where: { familyId, createdByUserId: actorId, assetId: { not: null }, OR: [{ isDeleted: false }, { isDeleted: null }] },
      select: { assetId: true },
    }),
    prisma.confidentialInstruction.findMany({
      where: { familyId, createdByUserId: actorId, isDeleted: false },
      select: { id: true, instructionTitle: true },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.legacyItemRecipient.findMany({ where: { familyId, createdByUserId: actorId } }),
    prisma.legacyReleaseGrant.findMany({ where: { familyId, revokedAt: null }, select: { subjectType: true, subjectId: true, recipientMemberId: true } }),
    prisma.legacyVerificationCase.findFirst({ where: { familyId, rule: { ownerUserId: actorId } }, orderBy: { createdAt: 'desc' }, include: { items: true } }),
    openCase(prisma, familyId, actorId),
  ]);
  const attachedCounts = new Map<string, number>();
  for (const file of attachedFiles) {
    if (!file.assetId) continue;
    attachedCounts.set(file.assetId, (attachedCounts.get(file.assetId) ?? 0) + 1);
  }
  const items = [
    ...documents.map((row) => ({ ...catalogItem('DOCUMENT', row.id, row.fileName, 'Document', null, assignments, grants, latestCase, open), category: documentCategory(row.documentType), attachedCount: 0 })),
    ...assets.map((row) => ({
      ...catalogItem('ASSET', row.id, row.assetName, 'Account', attachedCounts.has(row.id) ? 'Includes its attached file' : null, assignments, grants, latestCase, open),
      category: assetCategory(row.assetType, row.assetName),
      attachedCount: attachedCounts.get(row.id) ?? 0,
    })),
    ...notes.map((row) => ({ ...catalogItem('CONFIDENTIAL', row.id, row.instructionTitle, 'Secure information', null, assignments, grants, latestCase, open), category: 'Secure Instructions', attachedCount: 0 })),
  ];
  const unavailableItems: { subjectType: 'DOCUMENT' | 'ASSET'; subjectId: string; title: string; reason: string }[] = [];
  const prepared = items.filter((item) => item.recipients.length > 0);
  const names = new Set(prepared.flatMap((item) => item.recipients.map((recipient) => recipient.memberId)));
  const summary = prepared.length === 0 ? 'No items prepared yet' : `${prepared.length} item${prepared.length === 1 ? '' : 's'} prepared for ${names.size} ${names.size === 1 ? 'person' : 'people'}`;
  return { canManage: true, summary, items, people, unavailableItems };
}

function documentCategory(documentType: string | null): string {
  if (documentType === 'BANKING') return 'Bank Accounts';
  if (documentType === 'INSURANCE') return 'Insurance Policies';
  if (documentType === 'PROPERTY') return 'Property and Assets';
  if (documentType === 'VEHICLE') return 'Vehicles';
  if (documentType === 'IDENTITY') return 'Identity';
  if (documentType === 'LEGAL') return 'Legal';
  if (documentType === 'MEDICAL') return 'Medical';
  if (documentType === 'EDUCATION') return 'Education';
  return 'Important Documents';
}

function assetCategory(assetType: string, assetName: string): string {
  if (assetType === 'BANK_ACCOUNT') return 'Bank Accounts';
  if (assetType === 'INSURANCE') return 'Insurance Policies';
  if (assetType === 'LOAN') return 'Loans';
  if (assetType === 'PROPERTY' || assetType === 'GOLD' || assetType === 'INVESTMENT') return 'Property and Assets';
  if (assetType === 'EMERGENCY_INFO' && assetName === 'Medical profile') return 'Medical';
  if (assetType === 'EMERGENCY_INFO') return 'Keys and valuables';
  return 'Other eligible personal records';
}

export async function releaseConfidentialNow(familyId: string, actorId: string, instructionId: string, password: string | undefined, now = new Date()): Promise<void> {
  await assertPassword(actorId, password, 'legacy-manual-release');
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
    const note = await tx.confidentialInstruction.findFirst({ where: { id: instructionId, familyId, isDeleted: false } });
    if (!note || note.createdByUserId !== actorId) throw new AppError(404, 'Not Found', 'Instruction not found');
    const rule = await tx.legacyReleaseRule.findUnique({ where: planRuleKey(familyId, actorId) });
    if (!rule?.ownerReleaseEnabled) throw new AppError(409, 'Conflict', 'Turn on owner approval before sharing this note');
    if (await openCase(tx, familyId, actorId)) throw new AppError(409, 'Conflict', 'A verification is already in progress');
    const items = await snapshotSubjects(tx, familyId, actorId, [{ type: 'CONFIDENTIAL', id: instructionId }]);
    if (items.length === 0) throw new AppError(400, 'Bad Request', 'Choose a recipient with an active account before sharing this note');
    const created = await tx.legacyVerificationCase.create({
      data: {
        familyId,
        ruleId: rule.id,
        state: 'RELEASED',
        checkInSnapshot: now,
        overdueAt: now,
        graceEndsAt: now,
        finalNoticeEndsAt: now,
        requiredApprovals: rule.requiredApprovals,
        releasedAt: now,
      },
    });
    await tx.legacyCaseItem.createMany({
      data: items.map((item) => ({ ...item, caseId: created.id })),
    });
    const granted = await writeGrants(tx, created.id, familyId, now);
    for (const userId of granted) {
      await notifyOnce(tx, created.id, familyId, userId, 'RECIPIENT', `legacy-recipient:${userId}`, COPY.releasedRecipient, actorId, now);
    }
  });
}

export async function pauseOpenVerification(familyId: string, actorId: string, now = new Date()): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
    const open = await openCase(tx, familyId, actorId);
    if (!open) return;
    await cancelCase(tx, open.id, actorId, now, 'PLAN_PAUSED');
  });
}

export type LegacyHandoffReason = 'AUTHOR_LEFT_HOUSEHOLD' | 'AUTHOR_REMOVED' | 'AUTHOR_HOUSEHOLD_DISSOLVED';

export async function handoffAuthorLegacyPlan(
  input: { userId: string; sourceFamilyId: string; targetFamilyId: string; reason: LegacyHandoffReason },
  now = new Date(),
  tx?: Tx,
): Promise<boolean> {
  if (input.sourceFamilyId === input.targetFamilyId) return false;
  if (tx) return freezeAndCopyPlan(tx, input, now);
  return prisma.$transaction(async (inner) => freezeAndCopyPlan(inner, input, now));
}

async function freezeAndCopyPlan(
  tx: Tx,
  input: { userId: string; sourceFamilyId: string; targetFamilyId: string; reason: LegacyHandoffReason },
  now: Date,
): Promise<boolean> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
    const sourceRule = await tx.legacyReleaseRule.findUnique({ where: planRuleKey(input.sourceFamilyId, input.userId) });
    const sourceSetup = await tx.legacyPlanSetup.findUnique({
      where: { familyId_ownerUserId: { familyId: input.sourceFamilyId, ownerUserId: input.userId } },
    });
    const sourceHelpers = await tx.legacyPlanHelper.count({ where: { familyId: input.sourceFamilyId, ownerUserId: input.userId } });
    const sourceRecipients = await tx.legacyItemRecipient.findMany({
      where: { familyId: input.sourceFamilyId, createdByUserId: input.userId },
      select: { subjectType: true, subjectId: true },
    });
    const sourceExclusions = await tx.legacyItemExclusion.findMany({
      where: { familyId: input.sourceFamilyId, ownerUserId: input.userId },
    });
    const sourceIsLive = Boolean(
      sourceSetup
      || (sourceRule && sourceRule.status !== 'DISABLED')
      || sourceHelpers > 0
      || sourceRecipients.length > 0
      || sourceExclusions.length > 0,
    );
    if (!sourceRule && !sourceIsLive) return false;

    const openCases = await tx.legacyVerificationCase.findMany({
      where: { familyId: input.sourceFamilyId, state: { in: [...OPEN_STATES] }, rule: { ownerUserId: input.userId } },
      select: { id: true },
    });
    for (const item of openCases) {
      await cancelCase(tx, item.id, input.userId, now, input.reason);
    }
    await tx.legacyVerificationRequest.updateMany({
      where: { status: 'PENDING', case: { familyId: input.sourceFamilyId, rule: { ownerUserId: input.userId } } },
      data: { status: 'INVALIDATED' },
    });
    await tx.legacyReleaseGrant.updateMany({
      where: { revokedAt: null, case: { familyId: input.sourceFamilyId, rule: { ownerUserId: input.userId } } },
      data: { revokedAt: now },
    });
    if (sourceRule && sourceRule.status !== 'DISABLED') {
      await tx.legacyReleaseRule.update({
        where: { id: sourceRule.id },
        data: { status: 'DISABLED', updatedAt: now },
      });
    }
    if (sourceSetup?.confirmedAt) {
      await tx.legacyPlanSetup.update({
        where: { id: sourceSetup.id },
        data: { confirmedAt: null, updatedAt: now },
      });
    }
    await tx.legacyPlanHelper.deleteMany({ where: { familyId: input.sourceFamilyId, ownerUserId: input.userId } });
    await tx.legacyItemRecipient.deleteMany({ where: { familyId: input.sourceFamilyId, createdByUserId: input.userId } });

    const moved = await movedAuthorSubjects(tx, input.targetFamilyId, input.userId);
    for (const exclusion of sourceExclusions) {
      if (!moved.has(`${exclusion.subjectType}:${exclusion.subjectId}`)) continue;
      await tx.legacyItemExclusion.update({
        where: { id: exclusion.id },
        data: { familyId: input.targetFamilyId },
      });
    }

    const destinationRule = await tx.legacyReleaseRule.findUnique({ where: planRuleKey(input.targetFamilyId, input.userId) });
    const destinationSetup = await tx.legacyPlanSetup.findUnique({
      where: { familyId_ownerUserId: { familyId: input.targetFamilyId, ownerUserId: input.userId } },
    });
    const destinationHelpers = await tx.legacyPlanHelper.count({ where: { familyId: input.targetFamilyId, ownerUserId: input.userId } });
    const destinationRecipients = await tx.legacyItemRecipient.count({
      where: { familyId: input.targetFamilyId, createdByUserId: input.userId },
    });
    const destinationLive = Boolean(
      destinationSetup
      || (destinationRule && destinationRule.status !== 'DISABLED')
      || destinationHelpers > 0
      || destinationRecipients > 0,
    );
    if (destinationLive || !sourceIsLive) return true;

    const selected = selectedMovedItems(sourceSetup?.selectedItems, sourceRecipients, moved);
    if (destinationRule) {
      await tx.legacyReleaseRule.update({
        where: { id: destinationRule.id },
        data: {
          inactivityDays: sourceRule?.inactivityDays ?? destinationRule.inactivityDays,
          requiredApprovals: sourceRule?.requiredApprovals ?? destinationRule.requiredApprovals,
          ownerReleaseEnabled: sourceRule?.ownerReleaseEnabled ?? destinationRule.ownerReleaseEnabled,
          status: 'PAUSED',
          lastOwnerCheckInAt: now,
          updatedAt: now,
        },
      });
    } else {
      await tx.legacyReleaseRule.create({
        data: {
          familyId: input.targetFamilyId,
          ownerUserId: input.userId,
          inactivityDays: sourceRule?.inactivityDays ?? null,
          requiredApprovals: sourceRule?.requiredApprovals ?? 2,
          ownerReleaseEnabled: sourceRule?.ownerReleaseEnabled ?? false,
          status: 'PAUSED',
          lastOwnerCheckInAt: now,
        },
      });
    }
    await tx.legacyPlanSetup.create({
      data: {
        familyId: input.targetFamilyId,
        ownerUserId: input.userId,
        currentStep: 1,
        selectedItems: selected,
        confirmedAt: null,
        updatedAt: now,
      },
    });
    return true;
}

export async function revokeLegacyAccessForUser(userId: string, now = new Date(), tx?: Tx): Promise<void> {
  if (tx) {
    await revokeAccessInTx(tx, userId, now);
    return;
  }
  await prisma.$transaction(async (inner) => {
    await revokeAccessInTx(inner, userId, now);
  });
}

async function revokeAccessInTx(tx: Tx, userId: string, now: Date): Promise<void> {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${LOCK_KEY})`;
    await tx.legacyReleaseGrant.updateMany({ where: { recipientUserId: userId, revokedAt: null }, data: { revokedAt: now } });
    await tx.legacyVerificationRequest.updateMany({
      where: { helperUserId: userId, status: 'PENDING' },
      data: { status: 'INVALIDATED' },
    });
    const helperCases = await tx.legacyVerificationRequest.findMany({
      where: { helperUserId: userId, case: { state: { in: [...OPEN_STATES] } } },
      select: { caseId: true, case: { select: { familyId: true, requiredApprovals: true, state: true, rule: { select: { ownerUserId: true } } } } },
    });
    for (const row of helperCases) {
      if (row.case.state === 'RELEASED' || row.case.state === 'CANCELLED') continue;
      const ownerId = row.case.rule.ownerUserId;
      const helpers = await listHelpers(tx, row.case.familyId, ownerId);
      const helperIds = new Set(helpers.map((helper) => helper.userId));
      const requests = await tx.legacyVerificationRequest.findMany({ where: { caseId: row.caseId } });
      const approved = new Set(requests.filter((request) => request.status === 'APPROVED' && helperIds.has(request.helperUserId)).map((request) => request.helperUserId));
      const stillPending = requests.filter((request) => request.status === 'PENDING' && helperIds.has(request.helperUserId)).length;
      const helperBlock = helperReleaseBlock(helpers.length, row.case.requiredApprovals);
      if (helperBlock || approved.size + stillPending < row.case.requiredApprovals) {
        if (row.case.state === 'ON_HOLD') continue;
        await tx.legacyVerificationCase.updateMany({
          where: { id: row.caseId, state: { in: [...OPEN_STATES] } },
          data: { state: 'ON_HOLD', holdReason: helperBlock ?? 'A trusted helper is no longer eligible', finalNoticeEndsAt: null, updatedAt: now },
        });
        await notifyOnce(tx, row.caseId, row.case.familyId, ownerId, 'ON_HOLD', 'legacy-hold-helper', COPY.hold, null, now);
      }
    }
}

export async function verificationStatus(familyId: string, actorId: string, now = new Date()) {
  const isPlanAuthor = await canPrepareLegacyPlan(familyId, actorId);
  const rule = isPlanAuthor ? await prisma.legacyReleaseRule.findUnique({ where: planRuleKey(familyId, actorId) }) : null;
  const open = isPlanAuthor
    ? await prisma.legacyVerificationCase.findFirst({
      where: { familyId, state: { in: [...OPEN_STATES] }, rule: { ownerUserId: actorId } },
      orderBy: { createdAt: 'desc' },
      include: { requests: true },
    })
    : null;
  const helperCase = await prisma.legacyVerificationCase.findFirst({
    where: { familyId, state: { in: [...OPEN_STATES] }, requests: { some: { helperUserId: actorId } } },
    orderBy: { createdAt: 'desc' },
    include: { requests: true },
  });
  const anchor = rule?.lastOwnerCheckInAt ?? null;
  const nextCheckInAt = rule?.inactivityDays && anchor ? new Date(anchor.getTime() + rule.inactivityDays * DAY_MS).toISOString() : null;
  const requestSource = helperCase ?? open;
  const ownRequest = requestSource?.requests.find((request) => request.helperUserId === actorId && request.status === 'PENDING' && request.expiresAt > now) ?? null;
  const disputeRequest = requestSource == null ? null : requestSource.requests.find((request) => {
    if (request.helperUserId !== actorId) return false;
    if (requestSource.state === 'FINAL_NOTICE') return request.status === 'PENDING' || request.status === 'APPROVED';
    if (requestSource.state === 'AWAITING_HELPER_APPROVAL') return request.status === 'PENDING' && request.expiresAt > now;
    return false;
  }) ?? null;
  const designated = isPlanAuthor && rule ? await designatedSummary(familyId, actorId) : [];
  const eligibleHelperCount = isPlanAuthor ? (await listHelpers(prisma, familyId, actorId)).length : 0;
  const disputed = requestSource?.requests.find((request) => request.helperUserId === actorId && request.status === 'DISPUTED') ?? null;
  const correction = disputed ? await prisma.legacyDisputeCorrection.findUnique({ where: { requestId: disputed.id } }) : null;
  return {
    automationEnabled: legacyAutomationEnabled(),
    explanation: 'Missing a check-in starts a verification process. Your private information is not shared automatically.',
    inactivityDays: rule?.inactivityDays ?? null,
    requiredApprovals: rule?.requiredApprovals ?? 0,
    lastOwnerCheckInAt: anchor?.toISOString() ?? null,
    nextCheckInAt,
    state: open?.state ?? null,
    graceEndsAt: open?.graceEndsAt.toISOString() ?? null,
    finalNoticeEndsAt: open?.finalNoticeEndsAt?.toISOString() ?? null,
    holdReason: isPlanAuthor ? open?.holdReason ?? null : null,
    needsCheckIn: isPlanAuthor && open != null,
    needsPassword: isPlanAuthor && open != null,
    requestId: ownRequest?.id ?? null,
    disputeRequestId: disputeRequest?.id ?? null,
    ownDisputedRequestId: disputed?.id ?? null,
    disputeCorrection: correction
      ? { id: correction.id, status: correction.status, reportedAt: correction.reportedAt.toISOString() }
      : null,
    eligibleHelperCount,
    ...helperPlanCopy(eligibleHelperCount),
    automaticReleaseActive: Boolean(isPlanAuthor && legacyAutomationEnabled() && (await planReadyForVerifiedRelease(familyId, actorId, rule))),
    designated,
    serverTime: now.toISOString(),
  };
}

async function advanceRule(tx: Tx, rule: LegacyReleaseRule, now: Date): Promise<void> {
  const anchor = rule.lastOwnerCheckInAt;
  const dueAt = new Date(anchor.getTime() + (rule.inactivityDays ?? 0) * DAY_MS);
  const open = await openCase(tx, rule.familyId, rule.ownerUserId);
  if (open) {
    if (anchor > open.checkInSnapshot) {
      await cancelCase(tx, open.id, null, now, 'OWNER_CHECK_IN');
      return;
    }
    await advanceCase(tx, open.id, rule, now);
    return;
  }
  if (now < dueAt) return;
  const latest = await tx.legacyVerificationCase.findFirst({ where: { ruleId: rule.id }, orderBy: { createdAt: 'desc' } });
  if (latest && latest.checkInSnapshot.getTime() === anchor.getTime() && (latest.state === 'CANCELLED' || latest.state === 'RELEASED' || latest.state === 'EXPIRED' || latest.state === 'ON_HOLD')) {
    return;
  }
  await openGrace(tx, rule, anchor, dueAt, now);
}

async function advanceCase(tx: Tx, caseId: string, rule: LegacyReleaseRule, now: Date): Promise<void> {
  const current = await tx.legacyVerificationCase.findUnique({ where: { id: caseId } });
  if (!current) return;
  if (current.state === 'GRACE_PERIOD') {
    if (now < current.graceEndsAt) return;
    if (!(await ownerContactConfirmed(tx, current.id, 'GRACE_OWNER'))) {
      await holdForUnconfirmedOwnerContact(tx, current.id, rule.familyId, now, 'GRACE_OWNER', 'GRACE_PERIOD');
      return;
    }
    await beginHelperReview(tx, current.id, rule, now);
    return;
  }
  if (current.state === 'AWAITING_HELPER_APPROVAL') {
    await reviewApprovals(tx, current.id, rule.familyId, now);
    return;
  }
  if (current.state === 'FINAL_NOTICE') {
    if (!current.finalNoticeEndsAt || now < current.finalNoticeEndsAt) return;
    await releaseCase(tx, current.id, rule, now);
  }
}

async function openGrace(tx: Tx, rule: LegacyReleaseRule, anchor: Date, dueAt: Date, now: Date): Promise<void> {
  const ownerId = rule.ownerUserId;
  const items = await snapshotSubjects(tx, rule.familyId, ownerId);
  const created = await tx.legacyVerificationCase.create({
    data: {
      familyId: rule.familyId,
      ruleId: rule.id,
      state: 'GRACE_PERIOD',
      checkInSnapshot: anchor,
      overdueAt: dueAt,
      graceEndsAt: new Date(now.getTime() + GRACE_MS),
      requiredApprovals: Math.max(rule.requiredApprovals, 0),
    },
  });
  if (items.length > 0) {
    await tx.legacyCaseItem.createMany({ data: items.map((item) => ({ ...item, caseId: created.id })) });
  }
  await notifyOnce(tx, created.id, rule.familyId, ownerId, 'GRACE_STARTED', 'legacy-grace', COPY.grace, null, now);
  if (rule.requiredApprovals < MIN_VERIFIED_HELPERS) {
    await tx.legacyVerificationCase.update({
      where: { id: created.id },
      data: { state: 'ON_HOLD', holdReason: 'At least two trusted helpers must agree', updatedAt: now },
    });
    await notifyOnce(tx, created.id, rule.familyId, ownerId, 'ON_HOLD', 'legacy-hold-setup', COPY.hold, null, now);
  }
}

async function beginHelperReview(tx: Tx, caseId: string, rule: LegacyReleaseRule, now: Date): Promise<void> {
  const current = await tx.legacyVerificationCase.findUnique({ where: { id: caseId } });
  if (!current || current.state !== 'GRACE_PERIOD') return;
  const ownerId = rule.ownerUserId;
  const helpers = await listHelpers(tx, rule.familyId, ownerId);
  const helperBlock = helperReleaseBlock(helpers.length, current.requiredApprovals);
  if (helperBlock) {
    await tx.legacyVerificationCase.update({
      where: { id: caseId },
      data: { state: 'ON_HOLD', holdReason: helperBlock, updatedAt: now },
    });
    await notifyOnce(tx, caseId, rule.familyId, ownerId, 'ON_HOLD', 'legacy-hold-helpers', COPY.hold, null, now);
    return;
  }
  await tx.legacyVerificationCase.update({ where: { id: caseId }, data: { state: 'AWAITING_HELPER_APPROVAL', updatedAt: now } });
  const expiresAt = new Date(now.getTime() + REQUEST_MS);
  await tx.legacyVerificationRequest.createMany({
    data: helpers.map((helper) => ({
      caseId,
      helperMemberId: helper.memberId,
      helperUserId: helper.userId,
      status: 'PENDING' as const,
      expiresAt,
    })),
    skipDuplicates: true,
  });
  for (const helper of helpers) {
    await notifyOnce(tx, caseId, rule.familyId, helper.userId, 'HELPER_REQUESTED', `legacy-helper:${helper.userId}`, COPY.helpers, null, now);
  }
  await notifyOnce(tx, caseId, rule.familyId, ownerId, 'HELPERS_CONTACTED', 'legacy-helpers-contacted', 'Trusted helpers have been asked to confirm. Nothing has been shared.', null, now);
}

async function reviewApprovals(tx: Tx, caseId: string, familyId: string, now: Date): Promise<void> {
  const current = await tx.legacyVerificationCase.findUnique({ where: { id: caseId } });
  if (!current || current.state !== 'AWAITING_HELPER_APPROVAL') return;
  const requests = await tx.legacyVerificationRequest.findMany({ where: { caseId } });
  if (requests.some((request) => request.status === 'DISPUTED')) {
    await tx.legacyVerificationCase.updateMany({
      where: { id: caseId, state: 'AWAITING_HELPER_APPROVAL' },
      data: { state: 'ON_HOLD', holdReason: 'A trusted helper disputed the request', finalNoticeEndsAt: null, updatedAt: now },
    });
    await tx.legacyVerificationRequest.updateMany({ where: { caseId, status: 'PENDING' }, data: { status: 'INVALIDATED' } });
    return;
  }
  const ownerId = await planAuthorForCase(tx, caseId);
  const helpers = await listHelpers(tx, familyId, ownerId);
  const helperIds = new Set(helpers.map((helper) => helper.userId));
  const approved = new Set(requests.filter((request) => request.status === 'APPROVED' && helperIds.has(request.helperUserId)).map((request) => request.helperUserId));
  const pending = requests.filter((request) => request.status === 'PENDING' && request.expiresAt > now && helperIds.has(request.helperUserId));
  const helperBlock = helperReleaseBlock(helpers.length, current.requiredApprovals);
  if (helperBlock) {
    await tx.legacyVerificationCase.updateMany({
      where: { id: caseId, state: 'AWAITING_HELPER_APPROVAL' },
      data: { state: 'ON_HOLD', holdReason: helperBlock, finalNoticeEndsAt: null, updatedAt: now },
    });
    await notifyOnce(tx, caseId, familyId, ownerId, 'ON_HOLD', 'legacy-hold-helpers', COPY.hold, null, now);
    return;
  }
  if (approved.size >= current.requiredApprovals) {
    const flipped = await tx.legacyVerificationCase.updateMany({
      where: { id: caseId, state: 'AWAITING_HELPER_APPROVAL' },
      data: { state: 'FINAL_NOTICE', finalNoticeEndsAt: new Date(now.getTime() + FINAL_MS), updatedAt: now },
    });
    if (flipped.count !== 1) return;
    await notifyOnce(tx, caseId, familyId, ownerId, 'FINAL_NOTICE', 'legacy-final', COPY.finalNotice, null, now);
    return;
  }
  if (approved.size + pending.length < current.requiredApprovals) {
    const expired = pending.length === 0 && requests.some((request) => request.status === 'PENDING' && request.expiresAt <= now);
    await tx.legacyVerificationCase.update({
      where: { id: caseId },
      data: {
        state: expired ? 'EXPIRED' : 'ON_HOLD',
        holdReason: expired ? null : 'Not enough trusted helpers remain',
        updatedAt: now,
      },
    });
    await notifyOnce(tx, caseId, familyId, ownerId, expired ? 'EXPIRED' : 'ON_HOLD', expired ? 'legacy-expired' : 'legacy-hold-count', expired ? 'Legacy verification ended without enough confirmations. Nothing was shared.' : COPY.hold, null, now);
  }
}

async function releaseCase(tx: Tx, caseId: string, rule: LegacyReleaseRule, now: Date): Promise<void> {
  const current = await tx.legacyVerificationCase.findUnique({ where: { id: caseId } });
  if (!current || current.state !== 'FINAL_NOTICE') return;
  if (!current.finalNoticeEndsAt || now < current.finalNoticeEndsAt) return;
  if (rule.status !== 'ACTIVE' || rule.lastOwnerCheckInAt > current.checkInSnapshot) {
    await cancelCase(tx, caseId, null, now, 'OWNER_CHECK_IN');
    return;
  }
  const ownerId = rule.ownerUserId;
  const helpers = await listHelpers(tx, rule.familyId, ownerId);
  const helperIds = new Set(helpers.map((helper) => helper.userId));
  const approvedRows = await tx.legacyVerificationRequest.findMany({ where: { caseId, status: 'APPROVED' } });
  const approved = new Set(approvedRows.filter((request) => helperIds.has(request.helperUserId)).map((request) => request.helperUserId));
  const disputed = await tx.legacyVerificationRequest.count({ where: { caseId, status: 'DISPUTED' } });
  const helperBlock = helperReleaseBlock(helpers.length, current.requiredApprovals);
  if (disputed > 0 || helperBlock != null || approved.size < current.requiredApprovals) {
    await tx.legacyVerificationCase.updateMany({
      where: { id: caseId, state: 'FINAL_NOTICE' },
      data: {
        state: 'ON_HOLD',
        holdReason: disputed > 0 ? 'A trusted helper disputed the request' : helperBlock ?? 'Required confirmations are no longer valid',
        finalNoticeEndsAt: null,
        updatedAt: now,
      },
    });
    return;
  }
  if (!(await snapshotRecipientsEligible(tx, caseId, ownerId))) {
    await tx.legacyVerificationCase.updateMany({
      where: { id: caseId, state: 'FINAL_NOTICE' },
      data: { state: 'ON_HOLD', holdReason: 'A designated recipient is no longer eligible', finalNoticeEndsAt: null, updatedAt: now },
    });
    return;
  }
  if (!(await ownerContactConfirmed(tx, caseId, 'GRACE_OWNER')) || !(await ownerContactConfirmed(tx, caseId, 'FINAL_OWNER'))) {
    await holdForUnconfirmedOwnerContact(tx, caseId, rule.familyId, now, 'FINAL_OWNER', 'FINAL_NOTICE');
    return;
  }
  const flipped = await tx.legacyVerificationCase.updateMany({
    where: { id: caseId, state: 'FINAL_NOTICE' },
    data: { state: 'RELEASED', releasedAt: now, updatedAt: now },
  });
  if (flipped.count !== 1) return;
  const granted = await writeGrants(tx, caseId, rule.familyId, now);
  await notifyOnce(tx, caseId, rule.familyId, ownerId, 'RELEASED', 'legacy-released-owner', COPY.releasedOwner, null, now);
  for (const userId of granted) {
    await notifyOnce(tx, caseId, rule.familyId, userId, 'RECIPIENT', `legacy-recipient:${userId}`, COPY.releasedRecipient, null, now);
  }
}

async function writeGrants(tx: Tx, caseId: string, familyId: string, now: Date): Promise<Set<string>> {
  const items = await tx.legacyCaseItem.findMany({ where: { caseId } });
  const notified = new Set<string>();
  const noteIds = new Set<string>();
  for (const item of items) {
    const member = await tx.familyMember.findFirst({
      where: { id: item.recipientMemberId, familyId, userId: item.recipientUserId, isDeleted: false, user: { isDeleted: false } },
      select: { id: true },
    });
    if (!member) continue;
    await tx.legacyReleaseGrant.createMany({
      data: [{
        caseId,
        familyId,
        subjectType: item.subjectType,
        subjectId: item.subjectId,
        recipientMemberId: item.recipientMemberId,
        recipientUserId: item.recipientUserId,
        grantedAt: now,
      }],
      skipDuplicates: true,
    });
    notified.add(item.recipientUserId);
    if (item.subjectType === 'CONFIDENTIAL') noteIds.add(item.subjectId);
  }
  if (noteIds.size > 0) {
    await tx.confidentialInstruction.updateMany({
      where: { id: { in: [...noteIds] }, familyId },
      data: { isReleased: true, releasedAt: now, updatedAt: now },
    });
  }
  return notified;
}

async function cancelCase(tx: Tx, caseId: string, actorId: string | null, now: Date, reason: string): Promise<boolean> {
  const flipped = await tx.legacyVerificationCase.updateMany({
    where: { id: caseId, state: { in: [...OPEN_STATES] } },
    data: { state: 'CANCELLED', cancelledAt: now, updatedAt: now },
  });
  if (flipped.count !== 1) return false;
  const requests = await tx.legacyVerificationRequest.findMany({ where: { caseId } });
  await tx.legacyVerificationRequest.updateMany({ where: { caseId, status: 'PENDING' }, data: { status: 'INVALIDATED' } });
  const current = await tx.legacyVerificationCase.findUnique({ where: { id: caseId } });
  if (!current) return true;
  const ownerId = await planAuthorForCase(tx, caseId);
  await notifyOnce(tx, caseId, current.familyId, ownerId, 'CANCELLED', `legacy-cancel:${reason}`, COPY.cancelledOwner, actorId, now);
  const contacted = new Set(requests.map((request) => request.helperUserId));
  for (const helperId of contacted) {
    await notifyOnce(tx, caseId, current.familyId, helperId, 'REQUEST_CANCELLED', `legacy-cancel-helper:${helperId}`, COPY.cancelledHelper, actorId, now);
  }
  return true;
}

async function snapshotSubjects(
  tx: Tx,
  familyId: string,
  ownerId: string,
  only?: { type: LegacySubjectType; id: string }[],
): Promise<{ subjectType: LegacySubjectType; subjectId: string; recipientMemberId: string; recipientUserId: string }[]> {
  const members = await tx.familyMember.findMany({
    where: { familyId, isDeleted: false, userId: { not: null }, user: { isDeleted: false } },
    select: { id: true, userId: true },
  });
  const memberUser = new Map(members.map((member) => [member.id, member.userId as string]));
  const recipients = await tx.legacyItemRecipient.findMany({ where: { familyId, createdByUserId: ownerId } });
  const bySubject = new Map<string, string[]>();
  for (const recipient of recipients) {
    const key = `${recipient.subjectType}:${recipient.subjectId}`;
    const list = bySubject.get(key) ?? [];
    list.push(recipient.memberId);
    bySubject.set(key, list);
  }
  const rows: { subjectType: LegacySubjectType; subjectId: string; recipientMemberId: string; recipientUserId: string }[] = [];
  const wanted = (type: LegacySubjectType, id: string) => !only || only.some((item) => item.type === type && item.id === id);
  const documents = await tx.document.findMany({
    where: { familyId, createdByUserId: ownerId, OR: [{ isDeleted: false }, { isDeleted: null }] },
    select: { id: true, assetId: true },
  });
  const assets = await tx.financialAsset.findMany({
    where: { familyId, createdByUserId: ownerId, OR: [{ isDeleted: false }, { isDeleted: null }] },
    select: { id: true },
  });
  const notes = await tx.confidentialInstruction.findMany({
    where: { familyId, createdByUserId: ownerId, isDeleted: false },
    select: { id: true, recipientMemberId: true },
  });
  const push = (subjectType: LegacySubjectType, subjectId: string, memberIds: string[]) => {
    if (!wanted(subjectType, subjectId)) return;
    for (const memberId of new Set(memberIds)) {
      const recipientUserId = memberUser.get(memberId);
      if (!recipientUserId) continue;
      rows.push({ subjectType, subjectId, recipientMemberId: memberId, recipientUserId });
    }
  };
  for (const document of documents) {
    const fromAccount = document.assetId ? bySubject.get(`ASSET:${document.assetId}`) ?? [] : null;
    const recipients = fromAccount ?? bySubject.get(`DOCUMENT:${document.id}`) ?? [];
    push('DOCUMENT', document.id, recipients);
  }
  for (const asset of assets) push('ASSET', asset.id, bySubject.get(`ASSET:${asset.id}`) ?? []);
  for (const note of notes) {
    const extra = bySubject.get(`CONFIDENTIAL:${note.id}`) ?? [];
    push('CONFIDENTIAL', note.id, note.recipientMemberId ? [note.recipientMemberId, ...extra] : extra);
  }
  return rows;
}

async function designatedSummary(familyId: string, ownerId: string): Promise<{ subjectType: LegacySubjectType; subjectId: string; title: string; recipientCount: number }[]> {
  const items = await snapshotSubjects(prisma, familyId, ownerId);
  const grouped = new Map<string, { subjectType: LegacySubjectType; subjectId: string; recipientCount: number }>();
  for (const item of items) {
    const key = `${item.subjectType}:${item.subjectId}`;
    const current = grouped.get(key);
    if (current) current.recipientCount += 1;
    else grouped.set(key, { subjectType: item.subjectType, subjectId: item.subjectId, recipientCount: 1 });
  }
  const summaries = [];
  for (const item of grouped.values()) {
    summaries.push({ ...item, title: await subjectTitle(item.subjectType, item.subjectId) });
  }
  return summaries;
}

async function subjectTitle(subjectType: LegacySubjectType, subjectId: string): Promise<string> {
  if (subjectType === 'DOCUMENT') {
    const row = await prisma.document.findUnique({ where: { id: subjectId }, select: { fileName: true } });
    return row?.fileName ?? 'Document';
  }
  if (subjectType === 'ASSET') {
    const row = await prisma.financialAsset.findUnique({ where: { id: subjectId }, select: { assetName: true } });
    return row?.assetName ?? 'Account';
  }
  const row = await prisma.confidentialInstruction.findUnique({ where: { id: subjectId }, select: { instructionTitle: true } });
  return row?.instructionTitle ?? 'Secure information';
}

function helperReleaseBlock(helperCount: number, requiredApprovals: number): string | null {
  if (requiredApprovals < MIN_VERIFIED_HELPERS) return 'At least two trusted helpers must agree';
  if (helperCount < MIN_VERIFIED_HELPERS) return 'At least two trusted helpers are required';
  if (requiredApprovals > helperCount) return 'Not enough trusted helpers remain';
  return null;
}

function helperPlanCopy(helperCount: number): { helperPlanStatus: string; helperPlanMessage: string } {
  if (helperCount <= 0) {
    return { helperPlanStatus: 'Needs helpers', helperPlanMessage: 'Your plan is saved. Add trusted helpers when you\'re ready.' };
  }
  if (helperCount === 1) {
    return { helperPlanStatus: 'Prepared', helperPlanMessage: 'Your plan is saved. Add one more trusted helper to enable verified release.' };
  }
  return { helperPlanStatus: 'Ready for verification', helperPlanMessage: 'Your trusted helpers are selected. Review the remaining setup requirements.' };
}

async function planReadyForVerifiedRelease(familyId: string, ownerId: string, rule: { status: string; inactivityDays: number | null; requiredApprovals: number } | null): Promise<boolean> {
  if (!rule || rule.status !== 'ACTIVE' || !rule.inactivityDays || rule.inactivityDays <= 0) return false;
  const helpers = await listHelpers(prisma, familyId, ownerId);
  if (helperReleaseBlock(helpers.length, rule.requiredApprovals)) return false;
  return designatedRecipientsEligible(prisma, familyId, ownerId);
}

export async function listPlanHelpers(familyId: string, ownerId: string): Promise<{ memberId: string; userId: string }[]> {
  return listHelpers(prisma, familyId, ownerId);
}

async function listHelpers(tx: Tx | typeof prisma, familyId: string, ownerId: string): Promise<{ memberId: string; userId: string }[]> {
  const saved = await tx.legacyPlanHelper.findMany({
    where: { familyId, ownerUserId: ownerId },
    select: { memberId: true, member: { select: { userId: true, isDeleted: true, user: { select: { isDeleted: true } } } } },
  });
  const unique = new Map<string, { memberId: string; userId: string }>();
  if (saved.length > 0) {
    for (const row of saved) {
      const userId = row.member.userId;
      if (!userId || row.member.isDeleted || row.member.user?.isDeleted || userId === ownerId || unique.has(userId)) continue;
      unique.set(userId, { memberId: row.memberId, userId });
    }
    return [...unique.values()];
  }
  const householdOwner = await householdOwnerId(tx, familyId).catch(() => null);
  if (householdOwner !== ownerId) return [];
  const members = await tx.familyMember.findMany({
    where: { familyId, isDeleted: false, isExecutor: true, userId: { not: null }, user: { isDeleted: false } },
    select: { id: true, userId: true },
  });
  for (const member of members) {
    if (!member.userId || member.userId === ownerId || unique.has(member.userId)) continue;
    unique.set(member.userId, { memberId: member.id, userId: member.userId });
  }
  return [...unique.values()];
}

async function snapshotRecipientsEligible(tx: Tx, caseId: string, ownerId: string): Promise<boolean> {
  const items = await tx.legacyCaseItem.findMany({ where: { caseId } });
  return designatedRowsEligible(tx, ownerId, items.map((item) => ({ memberId: item.recipientMemberId, userId: item.recipientUserId })));
}

async function designatedRecipientsEligible(tx: Tx | typeof prisma, familyId: string, ownerId: string): Promise<boolean> {
  const rows = await tx.legacyItemRecipient.findMany({ where: { familyId, createdByUserId: ownerId }, select: { memberId: true } });
  const members = rows.length === 0 ? [] : await tx.familyMember.findMany({
    where: { id: { in: rows.map((row) => row.memberId) } },
    select: { id: true, userId: true },
  });
  const userByMember = new Map(members.map((member) => [member.id, member.userId]));
  return designatedRowsEligible(tx, ownerId, rows.map((row) => ({ memberId: row.memberId, userId: userByMember.get(row.memberId) ?? null })));
}

async function designatedRowsEligible(
  tx: Tx | typeof prisma,
  ownerId: string,
  rows: { memberId: string; userId: string | null }[],
): Promise<boolean> {
  if (rows.length === 0) return true;
  const members = await tx.familyMember.findMany({
    where: { id: { in: rows.map((row) => row.memberId) } },
    select: { id: true, userId: true, relationship: true, dateOfBirth: true, isDeleted: true, user: { select: { isDeleted: true } } },
  });
  const byId = new Map(members.map((member) => [member.id, member]));
  return rows.every((row) => {
    const member = byId.get(row.memberId);
    if (!member || member.isDeleted || member.userId == null || member.userId !== row.userId) return false;
    return recipientBlock({
      id: member.id,
      userId: member.userId,
      fullName: '',
      relationship: member.relationship,
      dateOfBirth: member.dateOfBirth,
      isDeleted: member.isDeleted,
      userDeleted: member.user?.isDeleted === true,
    }, ownerId) == null;
  });
}

async function eligibleHelper(tx: Tx, familyId: string, userId: string, ownerId: string): Promise<boolean> {
  if (userId === ownerId) return false;
  const helpers = await listHelpers(tx, familyId, ownerId);
  return helpers.some((helper) => helper.userId === userId);
}

type RosterMember = {
  id: string;
  userId: string | null;
  fullName: string;
  relationship: string;
  dateOfBirth: Date | null;
  isDeleted: boolean;
  userDeleted: boolean;
};

async function householdRoster(familyId: string): Promise<RosterMember[]> {
  const members = await prisma.familyMember.findMany({
    where: { familyId, isDeleted: false },
    select: { id: true, userId: true, fullName: true, relationship: true, dateOfBirth: true, isDeleted: true, user: { select: { isDeleted: true } } },
    orderBy: { fullName: 'asc' },
  });
  return members.map((member) => ({
    id: member.id,
    userId: member.userId,
    fullName: member.fullName,
    relationship: member.relationship,
    dateOfBirth: member.dateOfBirth,
    isDeleted: member.isDeleted,
    userDeleted: member.user?.isDeleted === true,
  }));
}

function recipientBlock(member: RosterMember, actorId: string): string | null {
  if (member.userId === actorId) return 'You already keep this item';
  if (!member.userId || member.userDeleted) return 'This person has not joined with their own account';
  if (isMinorMember(member)) return 'A child cannot receive Legacy items';
  return null;
}

function isMinorMember(member: Pick<RosterMember, 'relationship' | 'dateOfBirth'>): boolean {
  if (member.dateOfBirth) {
    const today = new Date();
    let age = today.getUTCFullYear() - member.dateOfBirth.getUTCFullYear();
    const month = today.getUTCMonth() - member.dateOfBirth.getUTCMonth();
    if (month < 0 || (month === 0 && today.getUTCDate() < member.dateOfBirth.getUTCDate())) age -= 1;
    return age < 18;
  }
  return member.relationship === 'CHILD';
}

function relationshipLabel(relationship: string): string {
  switch (relationship) {
    case 'SPOUSE': return 'Spouse';
    case 'CHILD': return 'Child';
    case 'PARENT': return 'Parent';
    case 'SIBLING': return 'Sibling';
    case 'SELF': return 'You';
    default: return 'Other';
  }
}

function catalogItem(
  subjectType: LegacySubjectType,
  subjectId: string,
  title: string,
  kind: string,
  note: string | null,
  assignments: { subjectType: LegacySubjectType; subjectId: string; memberId: string }[],
  grants: { subjectType: LegacySubjectType; subjectId: string; recipientMemberId: string }[],
  latestCase: { state: string; items: { subjectType: LegacySubjectType; subjectId: string }[] } | null,
  open: { id: string; items?: { subjectType: LegacySubjectType; subjectId: string }[] } | null,
) {
  const recipients = assignments
    .filter((row) => row.subjectType === subjectType && row.subjectId === subjectId)
    .map((row) => ({ memberId: row.memberId, released: grants.some((grant) => grant.subjectType === subjectType && grant.subjectId === subjectId && grant.recipientMemberId === row.memberId) }));
  const inOpenCase = Boolean(open && latestCase?.state && openState(latestCase.state) && latestCase.items.some((item) => item.subjectType === subjectType && item.subjectId === subjectId));
  const released = recipients.length > 0 && recipients.every((recipient) => recipient.released);
  const wasCancelled = latestCase?.state === 'CANCELLED' && latestCase.items.some((item) => item.subjectType === subjectType && item.subjectId === subjectId) && !released;
  const status = recipients.length === 0
    ? 'needs_recipient'
    : inOpenCase
      ? 'verification_pending'
      : released
        ? 'released'
        : wasCancelled
          ? 'cancelled'
          : 'ready';
  return { subjectType, subjectId, title, kind, note, status, recipients };
}

function openState(state: string): boolean {
  return state === 'GRACE_PERIOD' || state === 'AWAITING_HELPER_APPROVAL' || state === 'FINAL_NOTICE' || state === 'ON_HOLD';
}

async function recipientBundle(familyId: string, actorId: string, subjectType: LegacySubjectType, subjectId: string): Promise<{ subjectType: LegacySubjectType; subjectId: string; documentIds: string[] }> {
  if (subjectType === 'ASSET') {
    return { subjectType, subjectId, documentIds: await accountDocumentIds(familyId, actorId, subjectId) };
  }
  if (subjectType === 'DOCUMENT') {
    const document = await prisma.document.findFirst({
      where: { id: subjectId, familyId, createdByUserId: actorId, OR: [{ isDeleted: false }, { isDeleted: null }] },
      select: { assetId: true },
    });
    if (document?.assetId) {
      const asset = await prisma.financialAsset.findFirst({
        where: { id: document.assetId, familyId, createdByUserId: actorId, OR: [{ isDeleted: false }, { isDeleted: null }] },
        select: { id: true },
      });
      if (asset) return { subjectType: 'ASSET', subjectId: asset.id, documentIds: await accountDocumentIds(familyId, actorId, asset.id) };
    }
  }
  return { subjectType, subjectId, documentIds: [] };
}

async function accountDocumentIds(familyId: string, actorId: string, assetId: string): Promise<string[]> {
  const rows = await prisma.document.findMany({
    where: { familyId, createdByUserId: actorId, assetId, OR: [{ isDeleted: false }, { isDeleted: null }] },
    select: { id: true },
  });
  return rows.map((row) => row.id);
}

async function assertPreparableRecord(familyId: string, actorId: string, subjectType: LegacySubjectType, subjectId: string): Promise<void> {
  if (subjectType === 'DOCUMENT') {
    const row = await prisma.document.findFirst({ where: { id: subjectId, familyId, createdByUserId: actorId, OR: [{ isDeleted: false }, { isDeleted: null }] } });
    if (!row) throw new AppError(404, 'Not Found', 'Document not found');
    return;
  }
  if (subjectType === 'ASSET') {
    const row = await prisma.financialAsset.findFirst({ where: { id: subjectId, familyId, createdByUserId: actorId, OR: [{ isDeleted: false }, { isDeleted: null }] } });
    if (!row) throw new AppError(404, 'Not Found', 'Account not found');
    return;
  }
  const row = await prisma.confidentialInstruction.findFirst({ where: { id: subjectId, familyId, createdByUserId: actorId, isDeleted: false } });
  if (!row) throw new AppError(404, 'Not Found', 'Instruction not found');
}

async function authorStillInHousehold(tx: Tx | typeof prisma, familyId: string, ownerUserId: string): Promise<boolean> {
  const membership = await tx.familyMembership.findFirst({
    where: { familyId, userId: ownerUserId },
    select: { id: true },
  });
  if (!membership) return false;
  const profile = await tx.familyMember.findFirst({
    where: { familyId, userId: ownerUserId, isDeleted: false },
    select: { id: true },
  });
  return Boolean(profile);
}

async function movedAuthorSubjects(tx: Tx, familyId: string, userId: string): Promise<Set<string>> {
  const [assets, documents, notes] = await Promise.all([
    tx.financialAsset.findMany({
      where: { familyId, createdByUserId: userId, OR: [{ isDeleted: false }, { isDeleted: null }] },
      select: { id: true },
    }),
    tx.document.findMany({
      where: { familyId, createdByUserId: userId, assetId: null, OR: [{ isDeleted: false }, { isDeleted: null }] },
      select: { id: true },
    }),
    tx.confidentialInstruction.findMany({
      where: { familyId, createdByUserId: userId, isDeleted: false },
      select: { id: true },
    }),
  ]);
  return new Set([
    ...assets.map((row) => `ASSET:${row.id}`),
    ...documents.map((row) => `DOCUMENT:${row.id}`),
    ...notes.map((row) => `CONFIDENTIAL:${row.id}`),
  ]);
}

function selectedMovedItems(
  selectedItems: Prisma.JsonValue | undefined,
  recipients: { subjectType: LegacySubjectType; subjectId: string }[],
  moved: Set<string>,
): { subjectType: LegacySubjectType; subjectId: string }[] {
  const unique = new Map<string, { subjectType: LegacySubjectType; subjectId: string }>();
  const add = (subjectType: LegacySubjectType, subjectId: string) => {
    const key = `${subjectType}:${subjectId}`;
    if (!moved.has(key) || unique.has(key)) return;
    unique.set(key, { subjectType, subjectId });
  };
  if (Array.isArray(selectedItems)) {
    for (const row of selectedItems) {
      if (!row || typeof row !== 'object' || Array.isArray(row)) continue;
      const subjectType = 'subjectType' in row ? row.subjectType : null;
      const subjectId = 'subjectId' in row ? row.subjectId : null;
      if ((subjectType === 'DOCUMENT' || subjectType === 'ASSET' || subjectType === 'CONFIDENTIAL') && typeof subjectId === 'string') {
        add(subjectType, subjectId);
      }
    }
  }
  for (const recipient of recipients) add(recipient.subjectType, recipient.subjectId);
  return [...unique.values()];
}

async function openCase(tx: Tx | typeof prisma, familyId: string, ownerUserId: string) {
  return tx.legacyVerificationCase.findFirst({
    where: { familyId, state: { in: [...OPEN_STATES] }, rule: { ownerUserId } },
    orderBy: { createdAt: 'desc' },
  });
}

async function householdOwnerId(tx: Tx | typeof prisma, familyId: string): Promise<string> {
  const membership = await tx.familyMembership.findFirst({ where: { familyId, role: 'OWNER' }, select: { userId: true } });
  if (!membership) throw new AppError(404, 'Not Found', 'Household owner not found');
  return membership.userId;
}

async function planAuthorForCase(tx: Tx | typeof prisma, caseId: string): Promise<string> {
  const row = await tx.legacyVerificationCase.findUnique({ where: { id: caseId }, select: { rule: { select: { ownerUserId: true } } } });
  if (!row) throw new AppError(404, 'Not Found', 'Legacy verification not found');
  return row.rule.ownerUserId;
}

export async function assertLegacyPassword(userId: string, password: string | undefined, bucket: string): Promise<void> {
  await assertPassword(userId, password, bucket);
}

export async function assertLegacyConfirmation(userId: string, confirmation: LegacyConfirmation | string | undefined, bucket: string): Promise<void> {
  const input = typeof confirmation === 'string' || confirmation == null ? { password: confirmation ?? undefined } : confirmation;
  assertRate(userId, bucket);
  if (input.password) {
    await checkPassword(userId, input.password);
    return;
  }
  if (input.deviceToken) {
    const matches = await deviceLoginRepository.belongsTo(userId, input.deviceToken);
    if (!matches) throw new AppError(401, 'Unauthorized', 'Biometric confirmation is no longer valid. Enter your password.');
    return;
  }
  throw new AppError(401, 'Unauthorized', 'Enter your password or confirm with biometrics');
}

async function assertPassword(userId: string, password: string | undefined, bucket: string): Promise<void> {
  assertRate(userId, bucket);
  await checkPassword(userId, password);
}

async function checkPassword(userId: string, password: string | undefined): Promise<void> {
  if (!password) throw new AppError(401, 'Unauthorized', 'Enter your password to continue');
  const user = await userRepository.findActiveById(userId);
  if (!user?.passwordHash) throw new AppError(401, 'Unauthorized', 'Sign in again');
  const matches = await bcrypt.compare(password, user.passwordHash);
  if (!matches) throw new AppError(401, 'Unauthorized', 'Password does not match');
}

function assertRate(userId: string, bucket: string): void {
  const key = `${bucket}:${userId}`;
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((at) => now - at < 15 * 60 * 1000);
  if (recent.length >= 8) throw new AppError(429, 'Too Many Requests', 'Wait a few minutes and try again');
  recent.push(now);
  attempts.set(key, recent);
}

function correctionView(
  row: { id: string; caseId: string; requestId: string; status: string; reportedAt: Date; reviewOutcome: string | null },
  caseState: string,
): DisputeCorrectionView {
  return {
    id: row.id,
    caseId: row.caseId,
    requestId: row.requestId,
    status: row.status,
    reportedAt: row.reportedAt.toISOString(),
    reviewOutcome: row.reviewOutcome,
    caseState,
    caseResumed: false,
    grantsCreated: false,
  };
}

async function disputeRequest(
  tx: Tx,
  current: { id: string; state: string },
  requestId: string,
  status: string,
  expiresAt: Date,
  familyId: string,
  actorId: string,
  now: Date,
): Promise<void> {
  const openForDispute = current.state === 'AWAITING_HELPER_APPROVAL' || current.state === 'FINAL_NOTICE';
  if (!openForDispute) {
    if (current.state === 'RELEASED') throw new AppError(409, 'Conflict', 'This release was already completed');
    throw new AppError(409, 'Conflict', 'This verification request is no longer open');
  }
  if (status === 'DISPUTED') throw new AppError(409, 'Conflict', 'This verification request was already answered');
  if (status !== 'PENDING' && status !== 'APPROVED') throw new AppError(409, 'Conflict', 'This verification request is no longer open');
  if (current.state === 'AWAITING_HELPER_APPROVAL' && expiresAt <= now) {
    await tx.legacyVerificationRequest.updateMany({ where: { id: requestId, status: 'PENDING' }, data: { status: 'EXPIRED' } });
    throw new AppError(409, 'Conflict', 'This verification request has expired');
  }
  const flipped = await tx.legacyVerificationCase.updateMany({
    where: { id: current.id, state: { in: ['AWAITING_HELPER_APPROVAL', 'FINAL_NOTICE'] } },
    data: { state: 'ON_HOLD', holdReason: 'A trusted helper disputed the request', finalNoticeEndsAt: null, updatedAt: now },
  });
  if (flipped.count !== 1) {
    const latest = await tx.legacyVerificationCase.findUnique({ where: { id: current.id } });
    if (latest?.state === 'RELEASED') throw new AppError(409, 'Conflict', 'This release was already completed');
    throw new AppError(409, 'Conflict', 'This verification request is no longer open');
  }
  await tx.legacyVerificationRequest.update({
    where: { id: requestId },
    data: { status: 'DISPUTED', respondedAt: now, authenticatedAt: now },
  });
  await tx.legacyVerificationRequest.updateMany({
    where: { caseId: current.id, status: 'PENDING' },
    data: { status: 'INVALIDATED' },
  });
  await notifyOnce(tx, current.id, familyId, await planAuthorForCase(tx, current.id), 'DISPUTED', 'legacy-hold', COPY.hold, actorId, now);
}

async function ownerContactConfirmed(tx: Tx, caseId: string, purpose: 'GRACE_OWNER' | 'FINAL_OWNER'): Promise<boolean> {
  const confirmed = await tx.legacyNotificationAttempt.count({ where: { caseId, purpose, status: 'DELIVERED' } });
  if (confirmed > 0) return true;
  return simulatedOwnerContactConfirmed(caseId, purpose);
}

async function holdForUnconfirmedOwnerContact(
  tx: Tx,
  caseId: string,
  familyId: string,
  now: Date,
  purpose: 'GRACE_OWNER' | 'FINAL_OWNER',
  fromState: 'GRACE_PERIOD' | 'FINAL_NOTICE',
): Promise<void> {
  const flipped = await tx.legacyVerificationCase.updateMany({
    where: { id: caseId, state: fromState },
    data: {
      state: 'ON_HOLD',
      holdReason: OWNER_CONTACT_HOLD,
      ...(fromState === 'FINAL_NOTICE' ? { finalNoticeEndsAt: null } : {}),
      updatedAt: now,
    },
  });
  if (flipped.count !== 1) return;
  const ownerId = await planAuthorForCase(tx, caseId);
  await recordContactAttempt(tx, {
    caseId,
    familyId,
    userId: ownerId,
    purpose,
    status: 'FAILED',
    failureReason: 'No verified channel confirmed delivery',
    notificationId: null,
    now,
  });
  await notifyOnce(tx, caseId, familyId, ownerId, 'ON_HOLD', `legacy-hold-contact:${purpose}`, COPY.hold, null, now);
}

async function recordContactAttempt(
  tx: Tx,
  input: {
    caseId: string;
    familyId: string;
    userId: string;
    purpose: string;
    status: 'UNCONFIRMED' | 'FAILED';
    failureReason: string | null;
    notificationId: string | null;
    now: Date;
  },
): Promise<void> {
  const prior = await tx.legacyNotificationAttempt.count({
    where: { caseId: input.caseId, purpose: input.purpose, userId: input.userId },
  });
  await tx.legacyNotificationAttempt.create({
    data: {
      caseId: input.caseId,
      familyId: input.familyId,
      userId: input.userId,
      purpose: input.purpose,
      channel: CONTACT_CHANNEL,
      status: input.status,
      failureReason: input.failureReason,
      notificationId: input.notificationId,
      attemptNumber: prior + 1,
      attemptedAt: input.now,
    },
  });
}

function contactPurpose(eventType: string): string {
  if (eventType === 'GRACE_STARTED') return 'GRACE_OWNER';
  if (eventType === 'FINAL_NOTICE') return 'FINAL_OWNER';
  if (eventType === 'HELPER_REQUESTED') return 'HELPER';
  if (eventType === 'RECIPIENT') return 'RECIPIENT';
  return 'OWNER_STATUS';
}

async function notifyOnce(
  tx: Tx,
  caseId: string,
  familyId: string,
  userId: string,
  eventType: string,
  dedupeKey: string,
  message: string,
  actorUserId: string | null,
  now = new Date(),
): Promise<void> {
  const key = `${caseId}:${dedupeKey}`;
  try {
    await tx.legacyReleaseEvent.create({
      data: { caseId, familyId, actorUserId, eventType, message, dedupeKey: key },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return;
    throw error;
  }
  const notification = await tx.notification.create({
    data: {
      familyId,
      userId,
      notificationType: 'SYSTEM',
      title: 'Legacy plan',
      message,
      relatedEntityType: 'legacy_case',
      relatedEntityId: caseId,
      isRead: false,
      isDeleted: false,
    },
  });
  await recordContactAttempt(tx, {
    caseId,
    familyId,
    userId,
    purpose: contactPurpose(eventType),
    status: 'UNCONFIRMED',
    failureReason: null,
    notificationId: notification.id,
    now,
  });
}
