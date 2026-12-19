import type { FamilySnapshot } from './family-snapshot.js';
import { emergencyRoster } from './emergency-roster.js';
import type { AskCitation } from './ai.types.js';
import { answerAskIntent } from './ai.intent.js';
import { vaultGroupForAsset, vaultGroupForDocument } from './ai.vault.js';

export { vaultGroupForAsset, vaultGroupForDocument };

const STOP_WORDS = new Set([
  'where', 'is', 'our', 'the', 'a', 'an', 'and', 'or', 'what', 'who', 'which', 'are', 'for', 'my',
  'family', 'saved', 'show', 'me', 'do', 'we', 'have', 'of', 'to', 'in', 'on', 'under', 'this',
  'that', 'with', 'from', 'does', 'can', 'how', 'any', 'all',
]);

const TOPIC_PATTERNS: Record<string, RegExp> = {
  emergency: /emergency|guardian|hospital|doctor|medical|ambulance|allergy|medication/,
  insurance: /insurance|policy|helpline|insurer/,
  will: /will|testament|legacy|executor|legal/,
  property: /property|deed|mortgage|loan|home/,
  banking: /bank|account|routing/,
  school: /school|education|student|child|children|kid|minor/,
  pets: /pet|vet|dog|cat|vaccination/,
  travel: /passport|visa|travel|identity/,
};

type Scored = AskCitation & { score: number };

export function rankCitations(snapshot: FamilySnapshot, query: string, topic: string | null): AskCitation[] {
  const words = keywords(query);
  const topicPattern = topic ? TOPIC_PATTERNS[topic] : undefined;
  const profileQuery = mentionsEmergencyProfile(query) && !asksForEmergencyContacts(query, words);
  const scored: Scored[] = [
    ...snapshot.assets.filter((asset) => asset.assetType !== 'EMERGENCY_INFO' || profileQuery).map((asset) => scoreRecord({
      citation: {
        entityType: 'ASSET',
        entityId: asset.id,
        title: asset.assetName,
        detail: asset.assetType === 'EMERGENCY_INFO'
          ? (asset.notes?.trim() || 'Emergency info')
          : joinDetail(label(asset.assetType), asset.institutionName),
        phone: null,
        vaultGroupId: vaultGroupForAsset(asset.assetType),
      },
      haystack: [asset.assetName, asset.institutionName, asset.notes, asset.assetType, assetSynonyms(asset.assetType)].join(' '),
      topicHit: topicHit(topic, {
        assetType: asset.assetType,
        text: [asset.assetName, asset.notes, asset.institutionName].join(' '),
      }),
    }, words, topicPattern)),
    ...snapshot.documents.map((document) => scoreRecord({
      citation: {
        entityType: 'DOCUMENT',
        entityId: document.id,
        title: document.fileName,
        detail: document.documentType ? `${label(document.documentType)} document` : 'Document',
        phone: null,
        vaultGroupId: vaultGroupForDocument(document.documentType),
      },
      haystack: [document.fileName, document.originalFileName, document.documentType, documentSynonyms(document.documentType)].join(' '),
      topicHit: topicHit(topic, { documentType: document.documentType, text: `${document.fileName} ${document.originalFileName}` }),
    }, words, topicPattern)),
    ...snapshot.members.map((member) => scoreRecord({
      citation: {
        entityType: 'FAMILY_MEMBER',
        entityId: member.id,
        title: member.fullName,
        detail: joinDetail(label(member.relationship), member.mobile),
        phone: member.mobile,
        vaultGroupId: null,
      },
      haystack: [member.fullName, member.nickname, member.relationship, member.mobile, member.email, memberRoles(member), childSynonyms(member)].join(' '),
      topicHit: topicHit(topic, { member, text: member.fullName }),
    }, words, topicPattern)),
    ...snapshot.contacts.map((contact) => scoreRecord({
      citation: {
        entityType: 'EMERGENCY_CONTACT',
        entityId: contact.id,
        title: contact.contactName?.trim() || 'Emergency contact',
        detail: joinDetail('Emergency contact', contact.phone),
        phone: contact.phone,
        vaultGroupId: null,
      },
      haystack: [contact.contactName, contact.phone, contact.email, 'emergency contact'].join(' '),
      topicHit: topic === 'emergency',
    }, words, topicPattern)),
    ...snapshot.instructions.map((instruction) => scoreRecord({
      citation: {
        entityType: 'INSTRUCTION',
        entityId: instruction.id,
        title: instruction.title,
        detail: `${label(instruction.category)} instruction`,
        phone: null,
        vaultGroupId: null,
      },
      haystack: [instruction.title, instruction.instructionText, instruction.category].join(' '),
      topicHit: topicHit(topic, { instructionCategory: instruction.category, text: `${instruction.title} ${instruction.instructionText}` }),
    }, words, topicPattern)),
  ];

  if (snapshot.legacy && (topic === 'will' || words.some((word) => /legacy|will|release/.test(word)))) {
    scored.push({
      entityType: 'LEGACY',
      entityId: snapshot.legacy.id,
      title: 'Legacy release rule',
      detail: label(snapshot.legacy.status),
      phone: null,
      vaultGroupId: null,
      score: topic === 'will' ? 4 : 2,
    });
  }

  const intent = answerAskIntent(snapshot, query);
  if (intent) return intent.slice(0, 8);

  if (asksForEmergencyContacts(query, words)) {
    return emergencyRoster(snapshot.contacts, snapshot.members, snapshot.archivedMemberIds)
      .filter((person) => Boolean(person.phone?.replace(/\D/g, '')) && person.name.trim().toLowerCase() !== 'contact')
      .map((person) => ({
        entityType: person.memberId && person.id === person.memberId ? 'FAMILY_MEMBER' as const : 'EMERGENCY_CONTACT' as const,
        entityId: person.id,
        title: person.name.trim(),
        detail: ['Emergency contact', person.phone].filter(Boolean).join(' · '),
        phone: person.phone,
        vaultGroupId: null,
      }))
      .filter((citation) => citation.title.length > 0 && citation.title.toLowerCase() !== 'emergency contact');
  }

  return scored
    .filter((item) => item.score > 0)
    .sort((left, right) => right.score - left.score || left.title.localeCompare(right.title))
    .slice(0, 8)
    .map(({ score: _score, ...citation }) => citation);
}

function mentionsEmergencyProfile(query: string): boolean {
  return /blood|allerg|medic|ambulance|emergency profile|medical/.test(query.toLowerCase());
}

function asksForEmergencyContacts(query: string, words: string[]): boolean {
  return /emergency\s+contacts?/.test(query.toLowerCase()) || (words.includes('emergency') && words.some((word) => word.startsWith('contact')));
}

function asksForChildren(query: string): boolean {
  return /\b(children|child|kids?|minors?)\b/.test(query.toLowerCase());
}

function isChildMember(member: { relationship: string; dateOfBirth?: Date | string | null }): boolean {
  if (member.relationship === 'CHILD') return true;
  if (!member.dateOfBirth) return false;
  const born = member.dateOfBirth instanceof Date ? member.dateOfBirth : new Date(member.dateOfBirth);
  if (Number.isNaN(born.getTime())) return false;
  const today = new Date();
  let age = today.getUTCFullYear() - born.getUTCFullYear();
  const month = today.getUTCMonth() - born.getUTCMonth();
  if (month < 0 || (month === 0 && today.getUTCDate() < born.getUTCDate())) age -= 1;
  return age < 18;
}

function childSynonyms(member: { relationship: string; dateOfBirth?: Date | string | null }): string {
  return isChildMember(member) ? 'child children kid minor school student' : '';
}

function scoreRecord(
  record: { citation: AskCitation; haystack: string; topicHit: boolean },
  words: string[],
  topicPattern: RegExp | undefined,
): Scored {
  const haystack = record.haystack.toLowerCase();
  let score = 0;
  for (const word of words) {
    if (wordMatches(haystack, word)) score += 2;
  }
  const topicRelated = words.length === 0
    || record.topicHit
    || words.some((word) => topicPattern?.test(word) || wordMatches(haystack, word));
  if (record.topicHit && topicRelated) score += 3;
  return { ...record.citation, score };
}

function wordMatches(haystack: string, word: string): boolean {
  return variants(word).some((form) => haystack.includes(form));
}

function variants(word: string): string[] {
  const forms = [word];
  if (word.endsWith('ies') && word.length > 4) forms.push(`${word.slice(0, -3)}y`);
  else if (word.endsWith('s') && word.length > 3) forms.push(word.slice(0, -1));
  return forms;
}

function keywords(query: string): string[] {
  return [...new Set(query.toLowerCase().split(/[^a-z0-9+]+/).filter((word) => word.length > 2 && !STOP_WORDS.has(word)))];
}

function topicHit(topic: string | null, record: {
  assetType?: string;
  documentType?: string | null;
  instructionCategory?: string;
  member?: { relationship: string; dateOfBirth?: Date | string | null; isGuardian: boolean; isEmergencyContact: boolean; isExecutor: boolean };
  text: string;
}): boolean {
  if (!topic) return false;
  const text = record.text.toLowerCase();
  switch (topic) {
    case 'insurance':
      return record.assetType === 'INSURANCE' || record.documentType === 'INSURANCE' || record.instructionCategory === 'INSURANCE';
    case 'banking':
      return record.assetType === 'BANK_ACCOUNT' || record.documentType === 'BANKING' || record.instructionCategory === 'BANKING';
    case 'property':
      return record.assetType === 'PROPERTY' || record.assetType === 'LOAN' || record.documentType === 'PROPERTY' || record.instructionCategory === 'PROPERTY';
    case 'will':
      return record.documentType === 'LEGAL' || record.instructionCategory === 'LEGACY' || record.instructionCategory === 'LEGAL' || record.member?.isExecutor === true;
    case 'school':
      return record.documentType === 'EDUCATION' || Boolean(record.member && isChildMember(record.member));
    case 'travel':
      return record.documentType === 'IDENTITY';
    case 'pets':
      return /pet|vet|dog|cat|vaccination/.test(text);
    case 'emergency':
      return record.documentType === 'MEDICAL'
        || record.instructionCategory === 'EMERGENCY'
        || record.member?.isEmergencyContact === true;
    default:
      return TOPIC_PATTERNS[topic]?.test(text) ?? false;
  }
}

function memberRoles(member: { relationship: string; isGuardian: boolean; isEmergencyContact: boolean; isExecutor: boolean }): string {
  return [
    member.relationship,
    member.isGuardian ? 'guardian' : '',
    member.isEmergencyContact ? 'emergency contact' : '',
    member.isExecutor ? 'executor will' : '',
  ].filter(Boolean).join(' ');
}

function assetSynonyms(assetType: string): string {
  switch (assetType) {
    case 'BANK_ACCOUNT': return 'bank banking account';
    case 'INSURANCE': return 'insurance policy helpline insurer';
    case 'LOAN': return 'loan mortgage property';
    case 'PROPERTY': return 'property deed home mortgage';
    case 'EMERGENCY_INFO': return 'emergency medical hospital doctor';
    default: return '';
  }
}

function documentSynonyms(documentType: string | null): string {
  switch (documentType) {
    case 'INSURANCE': return 'insurance policy';
    case 'PROPERTY': return 'property deed';
    case 'IDENTITY': return 'passport visa travel identity';
    case 'BANKING': return 'bank account';
    case 'LEGAL': return 'will testament legal';
    case 'MEDICAL': return 'medical health';
    case 'EDUCATION': return 'school education';
    case 'VEHICLE': return 'vehicle car';
    default: return '';
  }
}

function label(value: string): string {
  return value.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function joinDetail(primary: string | null | undefined, secondary: string | null | undefined): string | null {
  const parts = [primary?.trim(), secondary?.trim()].filter((part): part is string => Boolean(part));
  return parts.length ? parts.join(' · ') : null;
}
