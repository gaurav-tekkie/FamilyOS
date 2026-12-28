import { createHash, randomBytes } from 'crypto';
import type { PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const DEVICE_LOGIN_TTL_MS = 90 * 24 * 60 * 60 * 1000;

export class DeviceLoginReplaceError extends Error {
  constructor() {
    super('Device login credential is no longer valid');
  }
}

export type DeviceLoginIssueInput = {
  enrollmentSecret?: string;
  previousToken?: string;
};

export class DeviceLoginRepository {
  constructor(private readonly db: PrismaClient) {}

  async issue(userId: string, input: DeviceLoginIssueInput = {}): Promise<{ token: string; enrollmentSecret: string; expiresAt: Date }> {
    const token = randomBytes(32).toString('base64url');
    const enrollmentSecret = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + DEVICE_LOGIN_TTL_MS);
    await this.db.$transaction(async (tx) => {
      const enrollmentId = await resolveEnrollment(tx, userId, input, enrollmentSecret);
      await tx.deviceLoginToken.updateMany({
        where: { enrollmentId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.deviceLoginToken.create({
        data: {
          userId,
          enrollmentId,
          tokenHash: hashToken(token),
          expiresAt,
        },
      });
    });
    return { token, enrollmentSecret, expiresAt };
  }

  async belongsTo(userId: string, token: string): Promise<boolean> {
    const row = await this.db.deviceLoginToken.findFirst({
      where: {
        userId,
        tokenHash: hashToken(token),
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    return Boolean(row);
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

  async revokeToken(userId: string, token: string): Promise<void> {
    const row = await this.db.deviceLoginToken.findFirst({
      where: { userId, tokenHash: hashToken(token), revokedAt: null },
    });
    if (!row) return;
    await this.db.$transaction(async (tx) => {
      await tx.deviceLoginToken.updateMany({
        where: { id: row.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      if (row.enrollmentId) {
        await tx.deviceLoginEnrollment.updateMany({
          where: { id: row.enrollmentId, userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    });
  }

  async revokeEnrollment(userId: string, input: DeviceLoginIssueInput): Promise<boolean> {
    const enrollmentId = await findEnrollmentId(this.db, userId, input);
    if (!enrollmentId) return false;
    await this.db.$transaction(async (tx) => {
      await tx.deviceLoginToken.updateMany({
        where: { enrollmentId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.deviceLoginEnrollment.updateMany({
        where: { id: enrollmentId, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
    return true;
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.db.$transaction(async (tx) => {
      await tx.deviceLoginToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await tx.deviceLoginEnrollment.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    });
  }
}

async function resolveEnrollment(
  tx: Parameters<Parameters<PrismaClient['$transaction']>[0]>[0],
  userId: string,
  input: DeviceLoginIssueInput,
  enrollmentSecret: string,
): Promise<string> {
  const bySecret = input.enrollmentSecret
    ? await tx.deviceLoginEnrollment.findFirst({
      where: { userId, secretHash: hashToken(input.enrollmentSecret), revokedAt: null },
    })
    : null;
  if (input.enrollmentSecret && !bySecret) {
    throw new DeviceLoginReplaceError();
  }

  const byToken = input.previousToken
    ? await tx.deviceLoginToken.findFirst({
      where: {
        userId,
        tokenHash: hashToken(input.previousToken),
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    })
    : null;
  if (input.previousToken && !byToken?.enrollmentId) {
    throw new DeviceLoginReplaceError();
  }
  if (bySecret && byToken && bySecret.id !== byToken.enrollmentId) {
    throw new DeviceLoginReplaceError();
  }

  const existingId = bySecret?.id ?? byToken?.enrollmentId ?? null;
  if (existingId) {
    const rotated = await tx.deviceLoginEnrollment.updateMany({
      where: { id: existingId, userId, revokedAt: null },
      data: { secretHash: hashToken(enrollmentSecret) },
    });
    if (rotated.count !== 1) {
      throw new DeviceLoginReplaceError();
    }
    return existingId;
  }

  const created = await tx.deviceLoginEnrollment.create({
    data: { userId, secretHash: hashToken(enrollmentSecret) },
  });
  return created.id;
}

async function findEnrollmentId(db: PrismaClient, userId: string, input: DeviceLoginIssueInput): Promise<string | null> {
  if (input.enrollmentSecret) {
    const enrollment = await db.deviceLoginEnrollment.findFirst({
      where: { userId, secretHash: hashToken(input.enrollmentSecret), revokedAt: null },
    });
    if (enrollment) return enrollment.id;
  }
  if (input.previousToken) {
    const token = await db.deviceLoginToken.findFirst({
      where: { userId, tokenHash: hashToken(input.previousToken), revokedAt: null },
    });
    return token?.enrollmentId ?? null;
  }
  return null;
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export const deviceLoginRepository = new DeviceLoginRepository(prisma);
