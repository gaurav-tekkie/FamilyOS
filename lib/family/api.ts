import { api, ApiError } from '@/lib/api/client';
import type { Family, FamilyInvitation, FamilyMemberRecord, MemberInput } from '@/lib/family/types';

export function currentFamily(): Promise<Family> {
  return api<Family>('/families/current');
}

export function createFamily(familyName: string): Promise<Family> {
  return api<Family>('/families', { method: 'POST', body: { familyName } });
}

export function updateCurrentFamily(familyName: string): Promise<Family> {
  return api<Family>('/families/current', { method: 'PATCH', body: { familyName } });
}

export function listMembers(includeDeleted = false): Promise<FamilyMemberRecord[]> {
  const query = includeDeleted ? '?includeDeleted=true' : '';
  return api<FamilyMemberRecord[]>(`/families/members${query}`);
}

export function createMember(input: MemberInput): Promise<FamilyMemberRecord> {
  return api<FamilyMemberRecord>('/families/members', { method: 'POST', body: input });
}

export function updateMember(id: string, input: Partial<MemberInput>): Promise<FamilyMemberRecord> {
  return api<FamilyMemberRecord>(`/families/members/${id}`, { method: 'PATCH', body: input });
}

export function deleteMember(id: string): Promise<void> {
  return api<void>(`/families/members/${id}`, { method: 'DELETE' });
}

export function purgeMember(id: string): Promise<void> {
  return api<void>(`/families/members/${id}/purge`, { method: 'POST' });
}

export function restoreMember(id: string): Promise<FamilyMemberRecord> {
  return api<FamilyMemberRecord>(`/families/members/${id}/restore`, { method: 'POST' });
}

export function listInvitations(): Promise<FamilyInvitation[]> {
  return api<FamilyInvitation[]>('/families/invitations');
}

export function createInvitation(): Promise<FamilyInvitation> {
  return api<FamilyInvitation>('/families/invitations', { method: 'POST', body: { role: 'MEMBER' } });
}

export function revokeInvitation(id: string): Promise<void> {
  return api<void>(`/families/invitations/${id}`, { method: 'DELETE' });
}

export type InvitationAccept = {
  familyId: string;
  role: string;
  joined: boolean;
  restoration: {
    previousRole: string;
    relationship: string;
    restoreUntil: string;
    familyName: string;
  } | null;
};

export function acceptInvitation(token: string, choice?: 'restore' | 'new'): Promise<InvitationAccept> {
  return api<InvitationAccept>('/families/invitations/accept', { method: 'POST', body: { token, choice } });
}

export function checkIn(): Promise<Family> {
  return api<Family>('/families/current/check-in', { method: 'POST' });
}

export function isMissingFamily(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
