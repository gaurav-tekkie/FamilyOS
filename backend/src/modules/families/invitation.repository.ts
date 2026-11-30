import { randomBytes } from 'crypto';
import type { FamilyInvitation, FamilyRole, PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class InvitationRepository {
  constructor(private readonly db: PrismaClient) {}

  listActive(familyId: string): Promise<FamilyInvitation[]> {
    return this.db.familyInvitation.findMany({
      where: { familyId, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
  }

  findByToken(token: string): Promise<FamilyInvitation | null> {
    return this.db.familyInvitation.findUnique({ where: { token } });
  }

  findForFamily(familyId: string, id: string): Promise<FamilyInvitation | null> {
    return this.db.familyInvitation.findFirst({ where: { id, familyId } });
  }

  remove(id: string): Promise<FamilyInvitation> {
    return this.db.familyInvitation.delete({ where: { id } });
  }

  create(familyId: string, invitedByUserId: string, role: FamilyRole): Promise<FamilyInvitation> {
    return this.db.familyInvitation.create({
      data: {
        familyId,
        invitedByUserId,
        role,
        token: randomBytes(9).toString('base64url'),
        expiresAt: new Date(Date.now() + INVITE_TTL_MS),
      },
    });
  }
}

export const invitationRepository = new InvitationRepository(prisma);
