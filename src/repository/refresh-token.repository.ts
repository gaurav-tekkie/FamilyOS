import { createHash } from 'crypto';
import type { PrismaClient } from '@prisma/client';
import { prisma } from '../config/prisma.js';

const activeToken = {
  OR: [{ revoked: false }, { revoked: null }],
};

export class RefreshTokenRepository {
  constructor(private readonly db: PrismaClient) {}

  create(userId: string, token: string, expiresAt: Date): Promise<unknown> {
    return this.db.refreshToken.create({
      data: {
        userId,
        token: hashToken(token),
        expiresAt,
        revoked: false,
      },
    });
  }

  async revokeActive(userId: string, token: string): Promise<boolean> {
    const result = await this.db.refreshToken.updateMany({
      where: {
        userId,
        token: hashToken(token),
        expiresAt: { gt: new Date() },
        ...activeToken,
      },
      data: { revoked: true },
    });
    return result.count > 0;
  }

  revokeAllForUser(userId: string): Promise<unknown> {
    return this.db.refreshToken.updateMany({
      where: {
        userId,
        ...activeToken,
      },
      data: { revoked: true },
    });
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export const refreshTokenRepository = new RefreshTokenRepository(prisma);
