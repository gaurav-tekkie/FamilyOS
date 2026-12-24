import type { FamilyInvitation, FamilyRole } from '@prisma/client';
import { AppError } from '../../utils/app-error.js';
import type { FamilyRepository } from './family.repository.js';
import type { FamilyService } from './family.service.js';
import type { InvitationRepository } from './invitation.repository.js';

export type InvitationAccept = {
  familyId: string;
  role: FamilyRole;
  joined: boolean;
  restoration: {
    previousRole: FamilyRole;
    relationship: string;
    restoreUntil: string;
    familyName: string;
  } | null;
};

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
    if (role === 'ADMIN' && membership.role !== 'OWNER') {
      throw new AppError(403, 'Forbidden', 'Only the family owner can invite an admin');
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

  async accept(actorId: string, token: string, choice?: 'restore' | 'new'): Promise<InvitationAccept> {
    const invite = await this.invitations.findByToken(token.trim());
    if (!invite || invite.expiresAt <= new Date()) {
      throw new AppError(400, 'Bad Request', 'Invitation is invalid or expired');
    }
    const restoration = await this.familyRecords.openRestoration(invite.familyId, actorId);
    if (restoration && !choice) {
      const family = await this.familyRecords.findById(invite.familyId);
      return {
        familyId: invite.familyId,
        role: restoration.previousRole,
        joined: false,
        restoration: {
          previousRole: restoration.previousRole,
          relationship: restoration.relationship,
          restoreUntil: new Date(restoration.restoreUntil).toISOString(),
          familyName: family?.familyName ?? 'this family',
        },
      };
    }
    if (restoration && choice === 'restore') {
      const role = await this.familyRecords.restoreDeparture(restoration, actorId);
      await this.familyRecords.consumeRestoration(restoration.id);
      await this.invitations.remove(invite.id);
      await this.familyRecords.restoreOriginRecords(actorId, invite.familyId);
      await this.familyRecords.discardSoloOwnedFamilies(actorId);
      return { familyId: invite.familyId, role, joined: true, restoration: null };
    }
    const existing = await this.familyRecords.findMembership(invite.familyId, actorId);
    if (!existing) {
      await this.familyRecords.createMembership({ familyId: invite.familyId, userId: actorId, role: invite.role });
    }
    if (choice === 'new' || restoration || await this.familyRecords.hadDeparture(invite.familyId, actorId)) {
      await this.familyRecords.joinAsNewProfile(invite.familyId, actorId, invite.role);
    }
    if (restoration) await this.familyRecords.consumeRestoration(restoration.id);
    await this.invitations.remove(invite.id);
    await this.familyRecords.restoreOriginRecords(actorId, invite.familyId);
    await this.familyRecords.discardSoloOwnedFamilies(actorId);
    return { familyId: invite.familyId, role: existing?.role ?? invite.role, joined: true, restoration: null };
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
