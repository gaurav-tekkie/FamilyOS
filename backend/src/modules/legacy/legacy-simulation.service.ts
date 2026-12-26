import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';
import { evaluateLegacyReleases } from './legacy-release.service.js';
import {
  actorInSimulationHousehold,
  householdIsSynthetic,
  legacyActionNow,
  readSimulationEnvironment,
  SIMULATION_EMAILS,
  SIMULATION_FAMILY_NAME,
  simulationHouseholdId,
} from './legacy-simulation.guard.js';

const PASSWORD = 'LegacySim1';
const DAY_MS = 24 * 60 * 60 * 1000;
const PEOPLE = [
  { email: SIMULATION_EMAILS[0], mobile: '9000000101', fullName: 'Legacy Test Owner', relationship: 'SELF' as const, role: 'OWNER' as const },
  { email: SIMULATION_EMAILS[1], mobile: '9000000102', fullName: 'Legacy Test Helper A', relationship: 'SPOUSE' as const, role: 'MEMBER' as const },
  { email: SIMULATION_EMAILS[2], mobile: '9000000103', fullName: 'Legacy Test Helper B', relationship: 'SIBLING' as const, role: 'MEMBER' as const },
  { email: SIMULATION_EMAILS[3], mobile: '9000000104', fullName: 'Legacy Test Recipient', relationship: 'CHILD' as const, role: 'MEMBER' as const },
];

export type ClockStep = 'MISSED_CHECK_IN' | 'AFTER_GRACE' | 'AFTER_FINAL' | 'EXPIRE_HELPERS';

export async function simulationStatus(userId: string) {
  const env = await readSimulationEnvironment();
  if (!env.ok) {
    return { enabled: false, authorized: false, reason: env.reason };
  }
  const familyId = await simulationHouseholdId();
  const authorized = familyId ? await actorInSimulationHousehold(userId) : false;
  return {
    enabled: true,
    authorized,
    reason: 'ready',
    scenarioReady: Boolean(familyId),
    canCreate: true,
  };
}

export async function createOrResetScenario(userId: string) {
  await assertEnvironment();
  const existingId = await simulationHouseholdId();
  if (existingId) {
    const owner = await prisma.familyMembership.findFirst({
      where: { familyId: existingId, role: 'OWNER' },
      select: { userId: true },
    });
    if (owner && owner.userId !== userId && !(await actorInSimulationHousehold(userId))) {
      throw new AppError(403, 'Forbidden', 'Only the synthetic test household can reset this scenario');
    }
    if (owner && owner.userId !== userId) {
      throw new AppError(403, 'Forbidden', 'Only the synthetic plan owner can reset this scenario');
    }
    await clearSyntheticHousehold(existingId);
  }
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  const users = [];
  for (const person of PEOPLE) {
    users.push(await upsertSyntheticUser(person, passwordHash));
  }
  const owner = users[0];
  if (!owner) throw new AppError(500, 'Internal Server Error', 'Synthetic owner was not created');
  const family = await prisma.family.create({ data: { familyName: SIMULATION_FAMILY_NAME } });
  const profiles = [];
  for (const [index, person] of PEOPLE.entries()) {
    const user = users[index];
    if (!user) continue;
    await prisma.familyMembership.create({
      data: { familyId: family.id, userId: user.id, role: person.role },
    });
    profiles.push(await prisma.familyMember.create({
      data: {
        familyId: family.id,
        userId: user.id,
        fullName: person.fullName,
        mobile: person.mobile,
        email: person.email,
        relationship: person.relationship,
        dateOfBirth: new Date('1988-01-15'),
        isVerified: true,
        isExecutor: person.role === 'MEMBER' && person.relationship !== 'CHILD',
      },
    }));
  }
  const ownerProfile = profiles[0];
  const recipientProfile = profiles[3];
  if (!ownerProfile || !recipientProfile) throw new AppError(500, 'Internal Server Error', 'Synthetic profiles were not created');
  const releasedDoc = await createSyntheticDocument(family.id, owner.id, ownerProfile.id, 'Legacy simulation shared note.txt', 'PRIVATE');
  const privateDoc = await createSyntheticDocument(family.id, owner.id, ownerProfile.id, 'Legacy simulation private note.txt', 'PRIVATE');
  const asset = await prisma.financialAsset.create({
    data: {
      familyId: family.id,
      ownerMemberId: ownerProfile.id,
      createdByUserId: owner.id,
      assetType: 'BANK_ACCOUNT',
      assetName: 'Legacy simulation savings',
      visibility: 'PRIVATE',
    },
  });
  const note = await prisma.confidentialInstruction.create({
    data: {
      familyId: family.id,
      createdByUserId: owner.id,
      instructionTitle: 'Legacy simulation instruction',
      instructionCategory: 'LEGACY',
      instructionText: 'Synthetic instruction for Legacy simulation only.',
      releaseTrigger: 'INACTIVITY',
    },
  });
  await prisma.emergencyContact.create({
    data: {
      familyId: family.id,
      familyMemberId: recipientProfile.id,
      contactName: 'Legacy Test Recipient',
      phone: '9000000104',
      email: SIMULATION_EMAILS[3],
      contactType: 'FAMILY',
      priorityOrder: 1,
    },
  });
  const now = new Date();
  await prisma.legacySimulationHousehold.create({
    data: { familyId: family.id, virtualNow: now, updatedAt: now },
  });
  await recordEvent(family.id, 'SCENARIO_CREATED', 'Simulated Legacy scenario created. Test data only.');
  return {
    familyName: SIMULATION_FAMILY_NAME,
    passwordHint: 'Use the documented simulation password for each synthetic account.',
    accounts: PEOPLE.map((person) => ({ fullName: person.fullName, email: person.email })),
    records: {
      sharedDocumentId: releasedDoc.id,
      privateDocumentId: privateDoc.id,
      assetId: asset.id,
      noteId: note.id,
    },
  };
}

export async function simulationDashboard(userId: string) {
  const familyId = await requireSyntheticActor(userId);
  const clock = await prisma.legacySimulationHousehold.findUnique({ where: { familyId } });
  const owner = await prisma.familyMembership.findFirst({ where: { familyId, role: 'OWNER' }, select: { userId: true } });
  const rule = owner ? await prisma.legacyReleaseRule.findFirst({ where: { familyId, ownerUserId: owner.userId } }) : null;
  const current = await prisma.legacyVerificationCase.findFirst({
    where: { familyId },
    orderBy: { createdAt: 'desc' },
    include: { requests: { select: { helperUserId: true, status: true, expiresAt: true } } },
  });
  const grants = await prisma.legacyReleaseGrant.count({ where: { familyId, revokedAt: null } });
  const events = await prisma.legacySimulationEvent.findMany({
    where: { familyId },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });
  const members = await prisma.familyMember.findMany({
    where: { familyId, isDeleted: false },
    select: { fullName: true, email: true },
    orderBy: { fullName: 'asc' },
  });
  const contacts = current
    ? await prisma.legacySimulationContact.findMany({
      where: { familyId, caseId: current.id },
      orderBy: { createdAt: 'desc' },
    })
    : [];
  const corrections = current
    ? await prisma.legacyDisputeCorrection.findMany({
      where: { familyId, caseId: current.id },
      select: { status: true },
      orderBy: { reportedAt: 'desc' },
    })
    : [];
  return {
    title: 'Legacy Simulation',
    warning: 'Test data only. No real information will be released.',
    familyName: SIMULATION_FAMILY_NAME,
    virtualNow: clock?.virtualNow.toISOString() ?? null,
    members,
    planStatus: rule?.status ?? null,
    inactivityDays: rule?.inactivityDays ?? null,
    caseState: current?.state ?? null,
    holdReason: current?.holdReason ?? null,
    helpers: current?.requests.map((request) => ({ status: request.status, expiresAt: request.expiresAt.toISOString() })) ?? [],
    grantCount: grants,
    simulatedContacts: contacts.map((row) => ({ purpose: row.purpose, channel: row.channel, status: row.status })),
    disputeCorrections: corrections.map((row) => ({ status: row.status })),
    events: events.map((event) => ({ eventType: event.eventType, message: event.message, createdAt: event.createdAt.toISOString() })),
    nextAction: nextAction(rule?.status ?? null, current?.state ?? null, contacts),
  };
}

export async function advanceSimulationClock(userId: string, step: ClockStep) {
  const familyId = await requireSyntheticOwner(userId);
  const owner = await prisma.familyMembership.findFirst({ where: { familyId, role: 'OWNER' }, select: { userId: true } });
  if (!owner) throw new AppError(409, 'Conflict', 'Synthetic owner is missing');
  const rule = await prisma.legacyReleaseRule.findFirst({ where: { familyId, ownerUserId: owner.userId } });
  const current = await prisma.legacyVerificationCase.findFirst({ where: { familyId }, orderBy: { createdAt: 'desc' } });
  const clock = await prisma.legacySimulationHousehold.findUnique({ where: { familyId } });
  if (!clock) throw new AppError(409, 'Conflict', 'Create the simulation scenario first');
  if (current?.state === 'ON_HOLD') throw new AppError(409, 'Conflict', 'Verification is on hold');
  let next = clock.virtualNow;
  if (step === 'MISSED_CHECK_IN') {
    if (current && isOpenCase(current.state)) throw new AppError(409, 'Conflict', 'Verification is already open');
    if (!rule?.lastOwnerCheckInAt || !rule.inactivityDays) throw new AppError(409, 'Conflict', 'Activate the Legacy plan before simulating a missed check-in');
    next = new Date(rule.lastOwnerCheckInAt.getTime() + rule.inactivityDays * DAY_MS + 60_000);
  } else if (step === 'AFTER_GRACE') {
    if (!current || current.state !== 'GRACE_PERIOD') throw new AppError(409, 'Conflict', 'Grace period is not open');
    next = new Date(current.graceEndsAt.getTime() + 60_000);
  } else if (step === 'AFTER_FINAL') {
    if (!current?.finalNoticeEndsAt || current.state !== 'FINAL_NOTICE') throw new AppError(409, 'Conflict', 'Final notice is not open');
    next = new Date(current.finalNoticeEndsAt.getTime() + 60_000);
  } else {
    const pending = await prisma.legacyVerificationRequest.findFirst({
      where: { case: { familyId }, status: 'PENDING' },
      orderBy: { expiresAt: 'asc' },
    });
    if (!pending) throw new AppError(409, 'Conflict', 'There is no pending helper request to expire');
    next = new Date(pending.expiresAt.getTime() + 60_000);
  }
  if (next.getTime() < clock.virtualNow.getTime()) next = clock.virtualNow;
  await prisma.legacySimulationHousehold.update({
    where: { familyId },
    data: { virtualNow: next, updatedAt: new Date() },
  });
  await recordEvent(familyId, 'CLOCK_ADVANCED', `Simulated clock advanced for ${step}.`);
  await evaluateLegacyReleases(next, { enabled: true, familyId });
  await recordEvaluation(familyId);
  return simulationDashboard(userId);
}

export async function evaluateCurrentStage(userId: string) {
  const familyId = await requireSyntheticOwner(userId);
  const clock = await prisma.legacySimulationHousehold.findUnique({ where: { familyId } });
  if (!clock) throw new AppError(409, 'Conflict', 'Create the simulation scenario first');
  const current = await prisma.legacyVerificationCase.findFirst({ where: { familyId }, orderBy: { createdAt: 'desc' } });
  if (current?.state === 'ON_HOLD') throw new AppError(409, 'Conflict', 'Verification is on hold');
  if (!current || current.state !== 'AWAITING_HELPER_APPROVAL') {
    throw new AppError(409, 'Conflict', 'Helper approval is not the current stage');
  }
  const caseCount = await prisma.legacyVerificationCase.count({ where: { familyId } });
  await evaluateLegacyReleases(clock.virtualNow, { enabled: true, familyId });
  const afterCount = await prisma.legacyVerificationCase.count({ where: { familyId } });
  if (afterCount !== caseCount) throw new AppError(409, 'Conflict', 'Evaluation must not open another verification case');
  await recordEvent(familyId, 'STAGE_EVALUATED', 'Simulated verification was evaluated at the current stage.');
  await recordEvaluation(familyId);
  return simulationDashboard(userId);
}

export async function simulateOwnerNotice(
  userId: string,
  purpose: 'GRACE_OWNER' | 'FINAL_OWNER',
  outcome: 'SIMULATED_DELIVERED' | 'UNCONFIRMED',
) {
  const familyId = await requireSyntheticOwner(userId);
  const current = await prisma.legacyVerificationCase.findFirst({
    where: { familyId, state: { in: ['GRACE_PERIOD', 'AWAITING_HELPER_APPROVAL', 'FINAL_NOTICE'] } },
    orderBy: { createdAt: 'desc' },
  });
  if (!current) throw new AppError(409, 'Conflict', 'There is no open Legacy verification');
  if (purpose === 'GRACE_OWNER' && current.state === 'FINAL_NOTICE') {
    throw new AppError(409, 'Conflict', 'Record the final owner notice for this stage');
  }
  if (purpose === 'FINAL_OWNER' && current.state !== 'FINAL_NOTICE') {
    throw new AppError(409, 'Conflict', 'Final notice is not open');
  }
  await prisma.legacySimulationContact.create({
    data: {
      familyId,
      caseId: current.id,
      purpose,
      channel: 'SIMULATED',
      status: outcome,
    },
  });
  await recordEvent(
    familyId,
    outcome === 'SIMULATED_DELIVERED' ? 'OWNER_NOTICE_SIMULATED' : 'OWNER_NOTICE_UNCONFIRMED',
    outcome === 'SIMULATED_DELIVERED'
      ? 'Simulated owner notice recorded separately from real delivery.'
      : 'Owner contact remains unconfirmed in the simulation.',
  );
  return simulationDashboard(userId);
}

export async function recordLegacySimulationAudit(familyId: string, eventType: string, message: string): Promise<void> {
  const env = await readSimulationEnvironment();
  if (!env.ok) return;
  const householdId = await simulationHouseholdId();
  if (!householdId || householdId !== familyId) return;
  await recordEvent(familyId, eventType, message);
}

async function recordEvaluation(familyId: string): Promise<void> {
  const current = await prisma.legacyVerificationCase.findFirst({ where: { familyId }, orderBy: { createdAt: 'desc' } });
  if (!current) return;
  if (current.state === 'GRACE_PERIOD') await recordEvent(familyId, 'VERIFICATION_STARTED', 'Simulated missed check-in opened verification. Nothing was shared.');
  if (current.state === 'ON_HOLD') await recordEvent(familyId, 'CASE_HELD', 'Simulated verification is on hold. Nothing was shared.');
  if (current.state === 'FINAL_NOTICE') await recordEvent(familyId, 'FINAL_NOTICE_STARTED', 'Simulated final notice window opened. Nothing was shared yet.');
  if (current.state === 'RELEASED') {
    await recordEvent(familyId, 'FINAL_NOTICE_COMPLETED', 'Simulated final notice completed.');
    await recordEvent(familyId, 'GRANT_ISSUED', 'Authorized synthetic recipient grants were issued by the Legacy workflow.');
  }
  if (current.state === 'CANCELLED') await recordEvent(familyId, 'CASE_CANCELLED', 'Simulated verification was cancelled. Nothing was shared.');
}

async function requireSyntheticActor(userId: string): Promise<string> {
  await assertEnvironment();
  const familyId = await simulationHouseholdId();
  if (!familyId || !(await actorInSimulationHousehold(userId))) {
    throw new AppError(403, 'Forbidden', 'Legacy simulation is limited to the synthetic test household');
  }
  return familyId;
}

async function requireSyntheticOwner(userId: string): Promise<string> {
  const familyId = await requireSyntheticActor(userId);
  const owner = await prisma.familyMembership.findFirst({ where: { familyId, userId, role: 'OWNER' }, select: { id: true } });
  if (!owner) throw new AppError(403, 'Forbidden', 'Only the synthetic plan owner can run this simulation step');
  return familyId;
}

async function assertEnvironment(): Promise<void> {
  const env = await readSimulationEnvironment();
  if (!env.ok) throw new AppError(404, 'Not Found', 'Not found');
}

async function upsertSyntheticUser(person: (typeof PEOPLE)[number], passwordHash: string) {
  const existing = await prisma.user.findFirst({ where: { email: person.email } });
  if (existing) {
    if (existing.mobile && existing.mobile !== person.mobile) {
      throw new AppError(409, 'Conflict', 'Synthetic account identifiers are already in use');
    }
    return prisma.user.update({
      where: { id: existing.id },
      data: { fullName: person.fullName, mobile: person.mobile, passwordHash, isDeleted: false, updatedAt: new Date() },
    });
  }
  const mobileOwner = await prisma.user.findFirst({ where: { mobile: person.mobile } });
  if (mobileOwner) throw new AppError(409, 'Conflict', 'Synthetic phone numbers are already in use');
  return prisma.user.create({
    data: { email: person.email, mobile: person.mobile, fullName: person.fullName, passwordHash },
  });
}

async function createSyntheticDocument(familyId: string, userId: string, ownerMemberId: string, fileName: string, visibility: 'PRIVATE') {
  const document = await prisma.document.create({
    data: {
      familyId,
      ownerMemberId,
      createdByUserId: userId,
      uploadedById: userId,
      documentType: 'OTHER',
      fileName,
      originalFileName: fileName,
      storageUrl: 'pending',
      mimeType: 'text/plain',
      visibility,
    },
  });
  const relative = `${familyId}/${document.id}/${fileName}`;
  const folder = path.resolve(process.cwd(), 'data', 'uploads', familyId, document.id);
  await mkdir(folder, { recursive: true });
  await writeFile(path.join(folder, fileName), 'Synthetic Legacy simulation document. Test data only.\n', 'utf8');
  return prisma.document.update({
    where: { id: document.id },
    data: { storageUrl: `local:${relative}`, fileSizeBytes: 58 },
  });
}

async function clearSyntheticHousehold(familyId: string): Promise<void> {
  if (!(await householdIsSynthetic(familyId))) {
    throw new AppError(403, 'Forbidden', 'Only the synthetic test household can be reset');
  }
  await prisma.$transaction(async (tx) => {
    await tx.legacyDisputeCorrection.deleteMany({ where: { familyId } });
    await tx.legacyReleaseGrant.deleteMany({ where: { familyId } });
    await tx.legacyCaseItem.deleteMany({ where: { case: { familyId } } });
    await tx.legacyVerificationRequest.deleteMany({ where: { case: { familyId } } });
    await tx.legacyNotificationAttempt.deleteMany({ where: { familyId } });
    await tx.legacyReleaseEvent.deleteMany({ where: { familyId } });
    await tx.legacyVerificationCase.deleteMany({ where: { familyId } });
    await tx.legacyItemRecipient.deleteMany({ where: { familyId } });
    await tx.legacyItemExclusion.deleteMany({ where: { familyId } });
    await tx.legacyPlanHelper.deleteMany({ where: { familyId } });
    await tx.legacyPlanSetup.deleteMany({ where: { familyId } });
    await tx.legacyReleaseRule.deleteMany({ where: { familyId } });
    await tx.legacySimulationContact.deleteMany({ where: { familyId } });
    await tx.legacySimulationEvent.deleteMany({ where: { familyId } });
    await tx.legacySimulationHousehold.deleteMany({ where: { familyId } });
    await tx.confidentialInstruction.deleteMany({ where: { familyId } });
    await tx.document.deleteMany({ where: { familyId } });
    await tx.financialAsset.deleteMany({ where: { familyId } });
    await tx.emergencyContact.deleteMany({ where: { familyId } });
    await tx.notification.deleteMany({ where: { familyId } });
    await tx.familyAuditEvent.deleteMany({ where: { familyId } });
    await tx.familyMember.deleteMany({ where: { familyId } });
    await tx.familyMembership.deleteMany({ where: { familyId } });
    await tx.family.delete({ where: { id: familyId } });
  });
}

async function recordEvent(familyId: string, eventType: string, message: string): Promise<void> {
  await prisma.legacySimulationEvent.create({ data: { familyId, eventType, message } });
}

function isOpenCase(state: string): boolean {
  return state === 'GRACE_PERIOD' || state === 'AWAITING_HELPER_APPROVAL' || state === 'FINAL_NOTICE' || state === 'ON_HOLD';
}

function nextAction(planStatus: string | null, caseState: string | null, contacts: Array<{ purpose: string; status: string }>): string {
  if (!planStatus || planStatus !== 'ACTIVE') return 'Open Legacy and finish plan setup, then activate it.';
  if (!caseState) return 'Simulate a missed check-in.';
  if (caseState === 'GRACE_PERIOD' && !contacts.some((row) => row.purpose === 'GRACE_OWNER' && row.status === 'SIMULATED_DELIVERED')) {
    return 'Record a simulated owner notice, or leave contact unconfirmed.';
  }
  if (caseState === 'GRACE_PERIOD') return 'Advance the simulated clock past the grace period.';
  if (caseState === 'AWAITING_HELPER_APPROVAL') return 'Sign in as each helper, then evaluate the current stage.';
  if (caseState === 'FINAL_NOTICE' && !contacts.some((row) => row.purpose === 'FINAL_OWNER' && row.status === 'SIMULATED_DELIVERED')) {
    return 'Record the simulated final owner notice.';
  }
  if (caseState === 'FINAL_NOTICE') return 'Advance the simulated clock past the final notice window.';
  if (caseState === 'RELEASED') return 'Sign in as the recipient and open Vault.';
  if (caseState === 'ON_HOLD') return 'Review the hold. Nothing was shared.';
  if (caseState === 'CANCELLED') return 'The verification was cancelled. Nothing was shared.';
  return 'Review the current Legacy status.';
}

export { householdIsSynthetic, legacyActionNow };
