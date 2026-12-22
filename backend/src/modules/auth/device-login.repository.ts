import { createHash, randomBytes } from 'crypto';
import type { PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const DEVICE_LOGIN_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export class DeviceLoginRepository {
  constructor(private readonly db: PrismaClient) {}

  async issue(userId: string): Promise<{ token: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + DEVICE_LOGIN_TTL_MS);
    await this.revokeAllForUser(userId);
    await this.db.deviceLoginToken.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt,
      },
    });
    return { token, expiresAt };
  }

  async consume(token: string): Promise<string | null> {
    const row = await this.db.deviceLoginToken.findFirst({
      where: {
        tokenHash: hashToken(token),
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!row) {
      return null;
    }
    await this.db.deviceLoginToken.update({
      where: { id: row.id },
      data: { expiresAt: new Date(Date.now() + DEVICE_LOGIN_TTL_MS) },
    });
    return row.userId;
  }

  revokeAllForUser(userId: string): Promise<unknown> {
    return this.db.deviceLoginToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export const deviceLoginRepository = new DeviceLoginRepository(prisma);
