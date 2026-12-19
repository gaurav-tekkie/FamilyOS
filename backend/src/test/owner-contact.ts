import assert from 'node:assert/strict';
import { prisma } from '../config/prisma.js';

// Test stand-in for a verified notification channel. The release service never
// marks an in-app row as delivered.
export async function simulateConfirmedOwnerContact(familyId: string, purpose: 'GRACE_OWNER' | 'FINAL_OWNER'): Promise<void> {
  const current = await prisma.legacyVerificationCase.findFirst({
    where: { familyId, state: { in: ['GRACE_PERIOD', 'AWAITING_HELPER_APPROVAL', 'FINAL_NOTICE'] } },
    orderBy: { createdAt: 'desc' },
  });
  assert.ok(current, 'open legacy case');
  const attempt = await prisma.legacyNotificationAttempt.findFirst({
    where: { caseId: current.id, purpose, status: 'UNCONFIRMED' },
    orderBy: { attemptNumber: 'desc' },
  });
  assert.ok(attempt, purpose);
  await prisma.legacyNotificationAttempt.update({ where: { id: attempt.id }, data: { status: 'DELIVERED' } });
}
