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
  sharedAccountCount: number;
  sharedTaskCount: number;
  sharedMemberCount: number;
  ownedDocumentCount: number;
  restoreUntil: string;
  requiresGuardian: boolean;
  canDissolve?: boolean;
  eligibleOwners: EligibleOwner[];
};

export function restorationExpiry(iso: string | null | undefined): { date: string; days: number } | null {
  if (!iso) return null;
  const end = new Date(iso);
  if (Number.isNaN(end.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const endDay = new Date(end);
  endDay.setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.round((endDay.getTime() - today.getTime()) / 86_400_000));
  const date = end.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  return { date, days };
}

export function restorationExpiryText(iso: string | null | undefined): string | null {
  const expiry = restorationExpiry(iso);
  if (!expiry) return null;
  const remaining = expiry.days === 1 ? '1 day remaining' : `${expiry.days} days remaining`;
  return `Previous membership available for restoration\n\nExpires on:\n${expiry.date}\n(${remaining})`;
}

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
