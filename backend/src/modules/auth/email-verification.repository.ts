import type { PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { createOtpCode, hashOtp, otpMatches } from './otp-hash.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_MS = 60 * 1000;

export class EmailVerificationRepository {
  constructor(private readonly db: PrismaClient) {}

  async recentlyIssued(userId: string, email: string): Promise<boolean> {
    const latest = await this.db.emailVerificationToken.findFirst({
      where: { userId, email },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true, deliveryStatus: true },
    });
    if (!latest || latest.deliveryStatus !== 'delivered') return false;
    return Date.now() - latest.createdAt.getTime() < RESEND_COOLDOWN_MS;
  }

  async issue(userId: string, email: string): Promise<{ id: string; code: string; expiresAt: Date }> {
    const code = createOtpCode();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    await this.db.emailVerificationToken.updateMany({
      where: { userId, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    const row = await this.db.emailVerificationToken.create({
      data: {
        userId,
        email,
        codeHash: hashOtp(code),
        expiresAt,
        createdAt: new Date(),
      },
    });
    return { id: row.id, code, expiresAt };
  }

  async recordDelivery(id: string, status: string): Promise<void> {
    await this.db.emailVerificationToken.update({
      where: { id },
      data: { deliveryStatus: status },
    });
  }

  async consume(userId: string, email: string, code: string): Promise<boolean> {
    const row = await this.db.emailVerificationToken.findFirst({
      where: {
        userId,
        email,
        consumedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!row) return false;
    if (row.attempts >= MAX_ATTEMPTS) {
      await this.db.emailVerificationToken.update({
        where: { id: row.id },
        data: { consumedAt: new Date() },
      });
      return false;
    }
    if (!otpMatches(code, row.codeHash)) {
      const attempts = row.attempts + 1;
      await this.db.emailVerificationToken.update({
        where: { id: row.id },
        data: {
          attempts,
          ...(attempts >= MAX_ATTEMPTS ? { consumedAt: new Date() } : {}),
        },
      });
      return false;
    }
    await this.db.emailVerificationToken.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    });
    return true;
  }
}

export const emailVerificationRepository = new EmailVerificationRepository(prisma);
