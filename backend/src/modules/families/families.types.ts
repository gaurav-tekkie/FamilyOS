export type FamilyRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';

export type FamilyResponse = {
  id: string;
  familyName: string;
  lastCheckInAt: string | null;
  inactivityThresholdDays: number | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateFamilyInput = {
  familyName: string;
  inactivityThresholdDays?: number;
};

export type UpdateFamilyInput = {
  familyName?: string;
  inactivityThresholdDays?: number;
};

export type FamilyMembershipResponse = {
  id: string;
  familyId: string;
  userId: string;
  role: FamilyRole;
  joinedAt: string | null;
};

export type CreateMembershipInput = {
  userId: string;
  role: FamilyRole;
};

export type UpdateMembershipInput = {
  role: FamilyRole;
};
