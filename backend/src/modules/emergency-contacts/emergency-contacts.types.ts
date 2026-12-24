export type EmergencyContactResponse = {
  id: string;
  familyId: string;
  familyMemberId: string | null;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  contactType: string | null;
  address: string | null;
  priorityOrder: number | null;
  isExternal: boolean;
  isDeleted: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

export type EmergencyContactWrite = {
  familyMemberId?: string | null;
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  contactType?: string | null;
  address?: string | null;
  priorityOrder?: number | null;
  isExternal?: boolean;
};
