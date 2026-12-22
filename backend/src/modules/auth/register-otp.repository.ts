import { createHash, randomInt } from 'crypto';
import type { PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export type PendingRegistration = {
  email: string | null;
  mobile: string | null;
  fullName: string;
  passwordHash: string;
};

export class RegisterOtpRepository {
  constructor(private readonly db: PrismaClient) {}

  async issue(pending: PendingRegistration): Promise<{ code: string; expiresAt: Date }> {
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);
    const previous = [
      pending.email ? { email: pending.email } : null,
      pending.mobile ? { mobile: pending.mobile } : null,
    ].filter((clause): clause is { email: string } | { mobile: string } => clause !== null);
    if (previous.length > 0) {
      await this.db.registerOtp.updateMany({
        where: { consumedAt: null, OR: previous },
        data: { consumedAt: new Date() },
      });
    }
    await this.db.registerOtp.create({
      data: {
        email: pending.email,
        mobile: pending.mobile,
        fullName: pending.fullName,
        passwordHash: pending.passwordHash,
        codeHash: hashCode(code),
        expiresAt,
      },
    });
    return { code, expiresAt };
  }

  async consume(identifier: { email: string | null; mobile: string | null }, code: string): Promise<PendingRegistration | null> {
    const row = await this.db.registerOtp.findFirst({
      where: {
        consumedAt: null,
        expiresAt: { gt: new Date() },
        ...(identifier.email ? { email: identifier.email } : { mobile: identifier.mobile }),
      },
      orderBy: { createdAt: 'desc' },
    });
    if (!row) {
      return null;
    }
    if (row.attempts >= MAX_ATTEMPTS) {
      await this.db.registerOtp.update({
        where: { id: row.id },
        data: { consumedAt: new Date() },
      });
      return null;
    }
    if (row.codeHash !== hashCode(code)) {
      await this.db.registerOtp.update({
        where: { id: row.id },
        data: { attempts: { increment: 1 } },
      });
      return null;
    }
    await this.db.registerOtp.update({
      where: { id: row.id },
      data: { consumedAt: new Date() },
    });
    return {
      email: row.email,
      mobile: row.mobile,
      fullName: row.fullName,
      passwordHash: row.passwordHash,
    };
  }
}

function hashCode(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export const registerOtpRepository = new RegisterOtpRepository(prisma);
