import { createHash, randomBytes } from 'crypto';
import type { PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const RESET_TTL_MS = 15 * 60 * 1000;

export class PasswordResetRepository {
  constructor(private readonly db: PrismaClient) {}

  async issue(userId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + RESET_TTL_MS);
    await this.db.passwordResetToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: new Date() },
    });
    await this.db.passwordResetToken.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt,
      },
    });
    return { token, expiresAt };
  }

  async consume(token: string): Promise<string | null> {
    const row = await this.db.passwordResetToken.findFirst({
      where: {
        tokenHash: hashToken(token),
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!row) {
      return null;
    }
    await this.db.passwordResetToken.update({
      where: { id: row.id },
      data: { usedAt: new Date() },
    });
    return row.userId;
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export const passwordResetRepository = new PasswordResetRepository(prisma);
