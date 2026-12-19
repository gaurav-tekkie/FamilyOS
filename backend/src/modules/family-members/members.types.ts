export const relationshipTypes = ['SELF', 'SPOUSE', 'CHILD', 'PARENT', 'SIBLING', 'OTHER'] as const;

export type RelationshipType = (typeof relationshipTypes)[number];

export type FamilyMemberResponse = {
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
  isOwner: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateMemberInput = {
  userId?: string | null;
  fullName: string;
  nickname?: string | null;
  mobile?: string | null;
  email?: string | null;
  relationship: RelationshipType;
  dateOfBirth?: string | null;
  photoUrl?: string | null;
  isPrimaryFinancialManager?: boolean;
  isExecutor?: boolean;
  isGuardian?: boolean;
  isEmergencyContact?: boolean;
  emergencyOptOut?: boolean;
  accessLevel?: number;
};

export type UpdateMemberInput = Partial<CreateMemberInput> & {
  isVerified?: boolean;
  profileCompletionPct?: number;
  lastReviewedAt?: string | null;
};
