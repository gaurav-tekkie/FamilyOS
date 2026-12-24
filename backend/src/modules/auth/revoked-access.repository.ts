import type { PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

export class RevokedAccessRepository {
  constructor(private readonly db: PrismaClient) {}

  async revoke(tokenId: string, userId: string, expiresAt: Date): Promise<void> {
    await this.db.revokedAccessToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
    await this.db.revokedAccessToken.upsert({
      where: { tokenId },
      create: { tokenId, userId, expiresAt },
      update: { expiresAt },
    });
  }

  async isRevoked(tokenId: string): Promise<boolean> {
    const row = await this.db.revokedAccessToken.findUnique({ where: { tokenId } });
    return Boolean(row && row.expiresAt.getTime() > Date.now());
  }
}

export const revokedAccessRepository = new RevokedAccessRepository(prisma);
