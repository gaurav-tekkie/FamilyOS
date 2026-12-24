import { createHash, randomInt } from 'crypto';
import type { PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const RESET_TTL_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;

export class PasswordResetRepository {
  constructor(private readonly db: PrismaClient) {}

  async recentlyIssued(userId: string): Promise<boolean> {
    const latest = await this.db.passwordResetToken.findFirst({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    return Boolean(latest && Date.now() - latest.createdAt.getTime() < RESEND_COOLDOWN_MS);
  }

  async issue(userId: string): Promise<{ code: string; expiresAt: Date }> {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = new Date(Date.now() + RESET_TTL_MS);
    await this.db.passwordResetToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: new Date() },
    });
    await this.db.passwordResetToken.create({
      data: {
        userId,
        tokenHash: hashCode(code),
        expiresAt,
      },
    });
    return { code, expiresAt };
  }

  async consume(userId: string, code: string): Promise<boolean> {
    const row = await this.db.passwordResetToken.findFirst({
      where: {
        userId,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!row) {
      return false;
    }
    if (row.attempts >= MAX_ATTEMPTS) {
      await this.db.passwordResetToken.update({
        where: { id: row.id },
        data: { usedAt: new Date() },
      });
      return false;
    }
    if (row.tokenHash !== hashCode(code)) {
      const attempts = row.attempts + 1;
      await this.db.passwordResetToken.update({
        where: { id: row.id },
        data: {
          attempts,
          ...(attempts >= MAX_ATTEMPTS ? { usedAt: new Date() } : {}),
        },
      });
      return false;
    }
    await this.db.passwordResetToken.update({
      where: { id: row.id },
      data: { usedAt: new Date() },
    });
    return true;
  }
}

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export const passwordResetRepository = new PasswordResetRepository(prisma);
