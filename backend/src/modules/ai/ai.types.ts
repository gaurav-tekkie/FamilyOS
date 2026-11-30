export const citationTypes = ['DOCUMENT', 'ASSET', 'FAMILY_MEMBER', 'INSTRUCTION', 'LEGACY', 'EMERGENCY_CONTACT', 'READINESS'] as const;

export type AskRequest = {
  query: string;
  topic?: string | null;
};

export type AskCitation = {
  entityType: (typeof citationTypes)[number];
  entityId: string;
  title: string;
  detail: string | null;
  phone: string | null;
  vaultGroupId: string | null;
};

export type AskResponse = {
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
  canEditPhone: boolean;
  emergencyOptOut?: boolean;
};

export type EmergencyPolicy = {
  id: string;
  name: string;
  policyNumber: string | null;
  company: string | null;
  helpline: string | null;
  documentId: string | null;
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
