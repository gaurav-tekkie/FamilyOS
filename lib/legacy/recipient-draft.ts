import type { LegacyCatalogItem } from '@/lib/legacy/api';

type RecipientDraft = {
  subjectType: LegacyCatalogItem['subjectType'];
  subjectId: string;
  memberIds: string[];
};

const drafts = new Map<string, RecipientDraft>();

function draftKey(subjectType: string, subjectId: string) {
  return `${subjectType}:${subjectId}`;
}

export function readRecipientDraft(subjectType: string, subjectId: string): string[] | null {
  return drafts.get(draftKey(subjectType, subjectId))?.memberIds ?? null;
}

export function writeRecipientDraft(subjectType: LegacyCatalogItem['subjectType'], subjectId: string, memberIds: string[]) {
  drafts.set(draftKey(subjectType, subjectId), { subjectType, subjectId, memberIds: [...memberIds] });
}

export function listRecipientDrafts(): RecipientDraft[] {
  return [...drafts.values()].map((draft) => ({ ...draft, memberIds: [...draft.memberIds] }));
}

export function clearRecipientDrafts() {
  drafts.clear();
}
