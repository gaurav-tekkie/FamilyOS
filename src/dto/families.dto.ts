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
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
  joinedAt: string | null;
};

export type CreateMembershipInput = {
  userId: string;
  role: FamilyMembershipResponse['role'];
};

export type UpdateMembershipInput = {
  role: FamilyMembershipResponse['role'];
};
