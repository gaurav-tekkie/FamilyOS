import type { FamilyInvitation, FamilyRole } from '@prisma/client';
import { AppError } from '../../utils/app-error.js';
import type { FamilyRepository } from './family.repository.js';
import type { FamilyService } from './family.service.js';
import type { InvitationRepository } from './invitation.repository.js';

export type InvitationResponse = {
  id: string;
  familyId: string;
  role: FamilyRole;
  expiresAt: string;
  createdAt: string;
  joinUrl: string;
};

const inviteBaseUrl = process.env.INVITE_BASE_URL ?? 'https://familyos.app/join';

export class InvitationService {
  constructor(
    private readonly invitations: InvitationRepository,
    private readonly families: FamilyService,
    private readonly familyRecords: FamilyRepository,
  ) {}

  async list(actorId: string): Promise<InvitationResponse[]> {
    const familyId = await this.currentFamilyId(actorId);
    await this.families.authorizeManager(familyId, actorId);
    const rows = await this.invitations.listActive(familyId);
    return rows.map(toInvitation);
  }

  async create(actorId: string, role: FamilyRole = 'MEMBER'): Promise<InvitationResponse> {
    const familyId = await this.currentFamilyId(actorId);
    const membership = await this.families.authorizeManager(familyId, actorId);
    if (role === 'OWNER' && membership.role !== 'OWNER') {
      throw new AppError(403, 'Forbidden', 'Only the family owner can invite another owner');
    }
    const row = await this.invitations.create(familyId, actorId, role);
    return toInvitation(row);
  }

  async revoke(actorId: string, invitationId: string): Promise<void> {
    const familyId = await this.currentFamilyId(actorId);
    await this.families.authorizeManager(familyId, actorId);
    const invite = await this.invitations.findForFamily(familyId, invitationId);
    if (!invite) throw new AppError(404, 'Not Found', 'Invitation not found');
    await this.invitations.remove(invite.id);
  }

  async accept(actorId: string, token: string): Promise<{ familyId: string; role: FamilyRole }> {
    const invite = await this.invitations.findByToken(token.trim());
    if (!invite || invite.expiresAt <= new Date()) {
      throw new AppError(400, 'Bad Request', 'Invitation is invalid or expired');
    }
    const existing = await this.familyRecords.findMembership(invite.familyId, actorId);
    if (!existing) {
      await this.familyRecords.createMembership({ familyId: invite.familyId, userId: actorId, role: invite.role });
    }
    await this.invitations.remove(invite.id);
    return { familyId: invite.familyId, role: existing?.role ?? invite.role };
  }

  private async currentFamilyId(actorId: string): Promise<string> {
    const family = await this.families.currentFamily(actorId);
    return family.id;
  }
}

function toInvitation(row: FamilyInvitation): InvitationResponse {
  return {
    id: row.id,
    familyId: row.familyId,
    role: row.role,
    expiresAt: row.expiresAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
    joinUrl: `${inviteBaseUrl}/${row.token}`,
  };
}
