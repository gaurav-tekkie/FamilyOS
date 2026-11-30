export const citationTypes = ['DOCUMENT', 'ASSET', 'FAMILY_MEMBER', 'INSTRUCTION', 'LEGACY'] as const;

export type AskRequest = {
  query: string;
  topic?: string | null;
};

export type AskCitation = {
  entityType: (typeof citationTypes)[number];
  entityId: string;
  title: string;
};

export type AskResponse = {
  answer: string;
  topic: string | null;
  citations: AskCitation[];
};
