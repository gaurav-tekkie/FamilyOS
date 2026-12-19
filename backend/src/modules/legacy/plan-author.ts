import { prisma } from '../../config/prisma.js';
import { AppError } from '../../utils/app-error.js';

export async function canPrepareLegacyPlan(familyId: string, actorId: string): Promise<boolean> {
  const member = await prisma.familyMember.findFirst({
    where: { familyId, userId: actorId, isDeleted: false, user: { isDeleted: false } },
    select: { relationship: true, dateOfBirth: true },
  });
  if (!member) return false;
  return !isMinorMember(member);
}

export async function assertPlanAuthor(familyId: string, actorId: string): Promise<void> {
  if (!(await canPrepareLegacyPlan(familyId, actorId))) {
    throw new AppError(403, 'Forbidden', 'Only an adult household member with their own account can prepare a Legacy plan');
  }
}

export function planRuleKey(familyId: string, ownerUserId: string) {
  return { familyId_ownerUserId: { familyId, ownerUserId } };
}

function isMinorMember(member: { relationship: string; dateOfBirth: Date | null }): boolean {
  if (member.dateOfBirth) {
    const today = new Date();
    let age = today.getUTCFullYear() - member.dateOfBirth.getUTCFullYear();
    const month = today.getUTCMonth() - member.dateOfBirth.getUTCMonth();
    if (month < 0 || (month === 0 && today.getUTCDate() < member.dateOfBirth.getUTCDate())) age -= 1;
    return age < 18;
  }
  return member.relationship === 'CHILD';
}
