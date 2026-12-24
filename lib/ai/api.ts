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

export type EmergencyContactCard = {
  id: string;
  name: string;
  contactType: string;
  relationship: string | null;
  phone: string | null;
  address: string | null;
  email: string | null;
  familyMemberId: string | null;
};

export type EmergencyMedicalProfile = {
  memberId: string;
  name: string;
  isSelf: boolean;
  canEdit: boolean;
  bloodGroup: string | null;
  allergies: string | null;
  medications: string | null;
  conditions: string | null;
  medicalNotes: string | null;
  school: string | null;
  instructions: string | null;
};

export type EmergencyPolicy = {
  id: string;
  name: string;
  insuranceType?: string | null;
  policyNumber: string | null;
  company: string | null;
  helpline: string | null;
  expiryDate?: string | null;
  policyholder?: string | null;
  nominee?: string | null;
  documentId?: string | null;
  canEdit?: boolean;
};

export type EmergencyDocumentRef = {
  id: string;
  title: string;
};

export type EmergencyChild = {
  id: string;
  name: string;
  phone: string | null;
  guardians: EmergencyPerson[];
  medical: EmergencyMedicalProfile | null;
};

export type EmergencyBrief = {
  selfMemberId?: string | null;
  contacts?: EmergencyContactCard[];
  parents: EmergencyPerson[];
  guardians: EmergencyPerson[];
  doctors: EmergencyPerson[];
  hospitals: EmergencyPerson[];
  medicalProfiles?: EmergencyMedicalProfile[];
  bloodGroup: string | null;
  allergies: string | null;
  medications: string | null;
  conditions: string | null;
  policies: EmergencyPolicy[];
  medicalDocuments: EmergencyDocumentRef[];
  insuranceDocuments: EmergencyDocumentRef[];
  children: EmergencyPerson[];
  childProfiles?: EmergencyChild[];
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
