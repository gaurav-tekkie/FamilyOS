export type Family = {
  id: string;
  familyName: string;
  lastCheckInAt: string | null;
  inactivityThresholdDays: number | null;
  createdAt: string;
  updatedAt: string;
};

export type RelationshipType = 'SELF' | 'SPOUSE' | 'CHILD' | 'PARENT' | 'SIBLING' | 'OTHER';

export type FamilyMemberRecord = {
  id: string;
  familyId: string;
  userId: string | null;
  fullName: string;
  nickname: string | null;
  mobile: string | null;
  email: string | null;
  relationship: RelationshipType;
  dateOfBirth: string | null;
  photoUrl: string | null;
  isPrimaryFinancialManager: boolean;
  isExecutor: boolean;
  isGuardian: boolean;
  isEmergencyContact: boolean;
  emergencyOptOut: boolean;
  accessLevel: number;
  isVerified: boolean;
  profileCompletionPct: number | null;
  lastReviewedAt: string | null;
  isDeleted: boolean;
  isOwner?: boolean;
  createdAt: string;
  updatedAt: string;
};

export type MemberInput = {
  fullName: string;
  relationship: RelationshipType;
  mobile?: string | null;
  email?: string | null;
  dateOfBirth?: string | null;
  isExecutor?: boolean;
  isGuardian?: boolean;
  isEmergencyContact?: boolean;
  emergencyOptOut?: boolean;
  accessLevel?: number;
};

export type FamilyInvitation = {
  id: string;
  familyId: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
  expiresAt: string;
  createdAt: string;
  joinUrl: string;
};
