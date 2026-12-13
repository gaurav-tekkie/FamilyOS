import { api } from '@/lib/api/client';

export type EligibleOwner = {
  userId: string | null;
  memberId: string | null;
  fullName: string;
  relationship: string;
  label: string;
  hasAccount: boolean;
};

export type LeaveImpact = {
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
  familyId: string;
  familyName: string;
  memberCount: number;
  canLeave: boolean;
  blockedReason: string | null;
  sharedDocumentCount: number;
  sharedTaskCount: number;
  sharedMemberCount: number;
  ownedDocumentCount: number;
  requiresGuardian: boolean;
  canDissolve?: boolean;
  eligibleOwners: EligibleOwner[];
};

export function canDissolveFamily(impact: LeaveImpact): boolean {
  if (impact.role !== 'OWNER' || impact.requiresGuardian) return false;
  if (typeof impact.canDissolve === 'boolean') return impact.canDissolve;
  return /dissolve/i.test(impact.blockedReason ?? '');
}

export type LeaveResult = {
  familyId: string;
  familyName: string;
  previousFamilyId: string;
};

export function leaveImpact(): Promise<LeaveImpact> {
  return api<LeaveImpact>('/family/leave-impact');
}

export function leaveFamily(): Promise<LeaveResult> {
  return api<LeaveResult>('/family/leave', { method: 'POST', body: { confirmation: 'LEAVE' } });
}

export function transferOwnership(member: Pick<EligibleOwner, 'userId' | 'memberId'>): Promise<{ familyId: string; ownerId: string }> {
  return api('/family/transfer-ownership', { method: 'POST', body: { userId: member.userId, memberId: member.memberId } });
}

export function dissolveFamily(): Promise<LeaveResult> {
  return api<LeaveResult>('/family/dissolve', { method: 'POST', body: { confirmation: 'DISSOLVE' } });
}
