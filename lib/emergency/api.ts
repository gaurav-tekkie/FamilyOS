import { api, ApiError } from '@/lib/api/client';

export type EmergencyContact = {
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
};

export type EmergencyContactInput = {
  contactName?: string | null;
  phone?: string | null;
  email?: string | null;
  contactType?: string | null;
  address?: string | null;
  priorityOrder?: number | null;
  isExternal?: boolean;
  familyMemberId?: string | null;
};

export function listContacts(includeDeleted = false): Promise<EmergencyContact[]> {
  const query = includeDeleted ? '?includeDeleted=true' : '';
  return api<EmergencyContact[]>(`/emergency-contacts${query}`);
}

export function createContact(input: EmergencyContactInput): Promise<EmergencyContact> {
  return api<EmergencyContact>('/emergency-contacts', { method: 'POST', body: input });
}

export function updateContact(id: string, input: EmergencyContactInput): Promise<EmergencyContact> {
  return api<EmergencyContact>(`/emergency-contacts/${id}`, { method: 'PATCH', body: input });
}

export function deleteContact(id: string): Promise<void> {
  return api<void>(`/emergency-contacts/${id}`, { method: 'DELETE' });
}

export function purgeContact(id: string): Promise<void> {
  return api<void>(`/emergency-contacts/${id}/purge`, { method: 'POST' });
}

export function restoreContact(id: string): Promise<EmergencyContact> {
  return api<EmergencyContact>(`/emergency-contacts/${id}/restore`, { method: 'POST' });
}

export function isMissingFamily(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
