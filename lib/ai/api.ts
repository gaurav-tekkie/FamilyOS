import { api } from '@/lib/api/client';

export type AskCitation = {
  entityType: 'DOCUMENT' | 'ASSET' | 'FAMILY_MEMBER' | 'INSTRUCTION' | 'LEGACY' | 'EMERGENCY_CONTACT' | 'READINESS';
  entityId: string;
  title: string;
  detail: string | null;
  phone: string | null;
  vaultGroupId: string | null;
};

export type AskResult = {
  answer: string;
  topic: string | null;
  citations: AskCitation[];
};

export type EmergencyPerson = {
  id: string;
  name: string;
  role: string;
  phone: string | null;
  detail: string | null;
  canEditPhone?: boolean;
  emergencyOptOut?: boolean;
};

export type EmergencyPolicy = {
  id: string;
  name: string;
  policyNumber: string | null;
  company: string | null;
  helpline: string | null;
  documentId?: string | null;
};

export type EmergencyDocumentRef = {
  id: string;
  title: string;
};

export type EmergencyBrief = {
  parents: EmergencyPerson[];
  guardians: EmergencyPerson[];
  doctors: EmergencyPerson[];
  hospitals: EmergencyPerson[];
  bloodGroup: string | null;
  allergies: string | null;
  medications: string | null;
  conditions: string | null;
  policies: EmergencyPolicy[];
  medicalDocuments: EmergencyDocumentRef[];
  insuranceDocuments: EmergencyDocumentRef[];
  children: EmergencyPerson[];
  homeAddress: string | null;
  ambulancePhone: string | null;
  guardianPhone: string | null;
  guardianName: string | null;
};

export function askFamily(query: string, topic?: string | null): Promise<AskResult> {
  return api<AskResult>('/ai/ask', { method: 'POST', body: { query, topic: topic || null } });
}

export function emergencyBrief(): Promise<EmergencyBrief> {
  return api<EmergencyBrief>('/ai/emergency');
}
