import { emergencyRoster } from './emergency-roster.js';
import type { FamilySnapshot } from './family-snapshot.js';
import type { AskCitation } from './ai.types.js';
import { vaultGroupForAsset, vaultGroupForDocument } from './ai.vault.js';

export function answerAskIntent(snapshot: FamilySnapshot, query: string): AskCitation[] | null {
  const text = query.trim().toLowerCase();
  if (!text) return null;

  if (asksForEmergencyContacts(text)) return emergencyCitations(snapshot);
  if (asksForEmergencyProfile(text)) return assetCitations(snapshot, (asset) => asset.assetType === 'EMERGENCY_INFO');
  if (asksForEmergencyInstructions(text)) return instructionCitations(snapshot, (instruction) => instruction.category === 'EMERGENCY');
  if (asksForMarkedEmergencyContacts(text)) return memberCitations(snapshot, (member) => member.isEmergencyContact);
  if (asksForGuardians(text)) return guardianCitations(snapshot);
  if (asksForChildren(text)) return childCitations(snapshot);
  if (asksForSpouse(text)) return memberCitations(snapshot, (member) => member.relationship === 'SPOUSE');
  if (asksForFamilyMembers(text)) return memberCitations(snapshot, () => true);
  if (asksForMembersWithPhone(text)) return memberCitations(snapshot, (member) => Boolean(member.mobile?.trim()));
  if (asksForMedicalDocuments(text)) return documentCitations(snapshot, (document) => document.documentType === 'MEDICAL');
  if (asksForSharedInsurance(text)) return sharedInsuranceCitations(snapshot);
  if (asksForInsuranceInstructions(text)) return instructionCitations(snapshot, (instruction) => instruction.category === 'INSURANCE');
  if (asksForInsuranceDocuments(text)) return documentCitations(snapshot, (document) => document.documentType === 'INSURANCE');
  if (asksForInsuranceCompanies(text)) return assetCitations(snapshot, (asset) => asset.assetType === 'INSURANCE' && Boolean(asset.institutionName?.trim()));
  if (asksForInsurance(text)) return insuranceCitations(snapshot);
  if (asksForExecutor(text)) return memberCitations(snapshot, (member) => member.isExecutor);
  if (asksForLegacyRule(text)) return legacyCitations(snapshot);
  if (asksForLegalInstructions(text)) return instructionCitations(snapshot, (instruction) => instruction.category === 'LEGAL');
  if (asksForLegacyInstructions(text)) return instructionCitations(snapshot, (instruction) => instruction.category === 'LEGACY');
  if (asksForLegalDocuments(text)) return documentCitations(snapshot, (document) => document.documentType === 'LEGAL');
  if (asksForWill(text)) return willCitations(snapshot);
  if (asksForLoans(text)) return assetCitations(snapshot, (asset) => asset.assetType === 'LOAN');
  if (asksForSharedProperty(text)) return sharedPropertyCitations(snapshot);
  if (asksForPropertyInstructions(text)) return instructionCitations(snapshot, (instruction) => instruction.category === 'PROPERTY');
  if (asksForPropertyDocuments(text)) return documentCitations(snapshot, (document) => document.documentType === 'PROPERTY');
  if (asksForPropertyAssets(text)) return assetCitations(snapshot, (asset) => asset.assetType === 'PROPERTY');
  if (asksForProperty(text)) return propertyCitations(snapshot);
  if (asksForSharedAccounts(text)) return assetCitations(snapshot, (asset) => asset.assetType === 'BANK_ACCOUNT' && isSharedAsset(asset));
  if (asksForSharedBankDocuments(text)) return documentCitations(snapshot, (document) => document.documentType === 'BANKING' && isSharedDocument(document));
  if (asksForBankingInstructions(text)) return instructionCitations(snapshot, (instruction) => instruction.category === 'BANKING');
  if (asksForBankingDocuments(text)) return documentCitations(snapshot, (document) => document.documentType === 'BANKING');
  if (asksForInvestments(text)) return assetCitations(snapshot, (asset) => asset.assetType === 'INVESTMENT');
  if (asksForGold(text)) return assetCitations(snapshot, (asset) => asset.assetType === 'GOLD');
  if (asksForBankAccounts(text)) return assetCitations(snapshot, (asset) => asset.assetType === 'BANK_ACCOUNT');
  if (asksForSharedEducation(text)) return documentCitations(snapshot, (document) => document.documentType === 'EDUCATION' && isSharedDocument(document));
  if (asksForEducation(text)) return educationCitations(snapshot, text === 'school');
  if (asksForVet(text)) return textCitations(snapshot, /vet|veterinar/);
  if (asksForVaccination(text)) return textCitations(snapshot, /vaccin|shot|rabies/);
  if (asksForPets(text)) return textCitations(snapshot, /pet|vet|dog|cat|vaccin/);
  if (asksForVisa(text)) return documentCitations(snapshot, (document) => document.documentType === 'IDENTITY' && /visa/.test(`${document.fileName} ${document.originalFileName ?? ''}`.toLowerCase()));
  if (asksForSharedTravel(text)) return documentCitations(snapshot, (document) => document.documentType === 'IDENTITY' && isSharedDocument(document));
  if (asksForTravel(text)) return documentCitations(snapshot, (document) => document.documentType === 'IDENTITY');
  if (asksForVehicles(text)) return documentCitations(snapshot, (document) => document.documentType === 'VEHICLE');
  if (asksForFamilyInstructions(text)) return instructionCitations(snapshot, () => true);
  return null;
}

function asksForEmergencyContacts(text: string): boolean {
  return /emergency\s+contacts?/.test(text);
}

function asksForEmergencyProfile(text: string): boolean {
  return /emergency profile/.test(text);
}

function asksForEmergencyInstructions(text: string): boolean {
  return /emergency/.test(text) && /instruction/.test(text);
}

function asksForMarkedEmergencyContacts(text: string): boolean {
  return /emergency contact/.test(text);
}

function asksForGuardians(text: string): boolean {
  return /guardian|parents?/.test(text);
}

function asksForChildren(text: string): boolean {
  return /\b(children|child|kids?|minors?)\b/.test(text);
}

function asksForSpouse(text: string): boolean {
  return /\bspouse\b/.test(text);
}

function asksForFamilyMembers(text: string): boolean {
  return /who is in (our|the) family/.test(text);
}

function asksForMembersWithPhone(text: string): boolean {
  return /family members/.test(text) && /phone/.test(text);
}

function asksForMedicalDocuments(text: string): boolean {
  return /medical/.test(text);
}

function asksForSharedInsurance(text: string): boolean {
  return /insurance/.test(text) && /shared|family see/.test(text);
}

function asksForInsuranceInstructions(text: string): boolean {
  return /insurance/.test(text) && /instruction/.test(text);
}

function asksForInsuranceDocuments(text: string): boolean {
  return /insurance/.test(text) && /document/.test(text);
}

function asksForInsuranceCompanies(text: string): boolean {
  return /insurance/.test(text) && /company/.test(text);
}

function asksForInsurance(text: string): boolean {
  return /insurance|insurer|policy|policies/.test(text);
}

function asksForExecutor(text: string): boolean {
  return /executor|trusted helper/.test(text);
}

function asksForLegacyRule(text: string): boolean {
  return /legacy/.test(text) && /release|rule|plan|status/.test(text);
}

function asksForLegalInstructions(text: string): boolean {
  return /legal/.test(text) && /instruction/.test(text);
}

function asksForLegacyInstructions(text: string): boolean {
  return /legacy/.test(text) && /instruction/.test(text);
}

function asksForLegalDocuments(text: string): boolean {
  return /legal/.test(text) && /document/.test(text);
}

function asksForWill(text: string): boolean {
  return /\bwill\b|testament/.test(text);
}

function asksForLoans(text: string): boolean {
  return /\bloans?\b|mortgage/.test(text);
}

function asksForSharedProperty(text: string): boolean {
  return /property/.test(text) && /shared/.test(text);
}

function asksForPropertyInstructions(text: string): boolean {
  return /property/.test(text) && /instruction/.test(text);
}

function asksForPropertyDocuments(text: string): boolean {
  return (/property/.test(text) && /document/.test(text)) || /\bdeeds?\b/.test(text);
}

function asksForPropertyAssets(text: string): boolean {
  return /property assets?/.test(text);
}

function asksForProperty(text: string): boolean {
  return /property|home records/.test(text);
}

function asksForSharedAccounts(text: string): boolean {
  return /accounts?/.test(text) && /shared/.test(text);
}

function asksForSharedBankDocuments(text: string): boolean {
  return /bank/.test(text) && /document/.test(text) && /shared/.test(text);
}

function asksForBankingInstructions(text: string): boolean {
  return /banking/.test(text) && /instruction/.test(text);
}

function asksForBankingDocuments(text: string): boolean {
  return /banking/.test(text) && /document/.test(text);
}

function asksForInvestments(text: string): boolean {
  return /investment/.test(text);
}

function asksForGold(text: string): boolean {
  return /\bgold\b/.test(text);
}

function asksForBankAccounts(text: string): boolean {
  return (/bank/.test(text) && /account|name|record/.test(text)) || /banks are on file/.test(text);
}

function asksForSharedEducation(text: string): boolean {
  return (/school|education/.test(text)) && /shared/.test(text);
}

function asksForEducation(text: string): boolean {
  return text === 'school' || /school|education|student/.test(text);
}

function asksForVet(text: string): boolean {
  return /\bvet\b|veterinar/.test(text);
}

function asksForVaccination(text: string): boolean {
  return /vaccin/.test(text);
}

function asksForPets(text: string): boolean {
  return /\bpets?\b/.test(text);
}

function asksForVisa(text: string): boolean {
  return /\bvisas?\b/.test(text);
}

function asksForSharedTravel(text: string): boolean {
  return (/travel|passport|identity/.test(text)) && /shared/.test(text);
}

function asksForTravel(text: string): boolean {
  return /passport|identity|travel/.test(text);
}

function asksForVehicles(text: string): boolean {
  return /vehicle/.test(text);
}

function asksForFamilyInstructions(text: string): boolean {
  return /family instructions/.test(text);
}

function emergencyCitations(snapshot: FamilySnapshot): AskCitation[] {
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

function guardianCitations(snapshot: FamilySnapshot): AskCitation[] {
  return memberCitations(snapshot, (member) => member.isGuardian || member.relationship === 'PARENT');
}

function childCitations(snapshot: FamilySnapshot): AskCitation[] {
  return memberCitations(snapshot, (member) => isChildMember(member));
}

function insuranceCitations(snapshot: FamilySnapshot): AskCitation[] {
  return [
    ...assetCitations(snapshot, (asset) => asset.assetType === 'INSURANCE'),
    ...documentCitations(snapshot, (document) => document.documentType === 'INSURANCE'),
  ];
}

function sharedInsuranceCitations(snapshot: FamilySnapshot): AskCitation[] {
  return [
    ...assetCitations(snapshot, (asset) => asset.assetType === 'INSURANCE' && isSharedAsset(asset)),
    ...documentCitations(snapshot, (document) => document.documentType === 'INSURANCE' && isSharedDocument(document)),
  ];
}

function sharedPropertyCitations(snapshot: FamilySnapshot): AskCitation[] {
  return [
    ...assetCitations(snapshot, (asset) => asset.assetType === 'PROPERTY' && isSharedAsset(asset)),
    ...documentCitations(snapshot, (document) => document.documentType === 'PROPERTY' && isSharedDocument(document)),
  ];
}

function instructionCitations(
  snapshot: FamilySnapshot,
  match: (instruction: FamilySnapshot['instructions'][number]) => boolean,
): AskCitation[] {
  return snapshot.instructions.filter(match).map(instructionCitation);
}

function propertyCitations(snapshot: FamilySnapshot): AskCitation[] {
  return [
    ...assetCitations(snapshot, (asset) => asset.assetType === 'PROPERTY'),
    ...documentCitations(snapshot, (document) => document.documentType === 'PROPERTY'),
  ];
}

function willCitations(snapshot: FamilySnapshot): AskCitation[] {
  return [
    ...documentCitations(snapshot, (document) => document.documentType === 'LEGAL' || /will|testament/.test(`${document.fileName} ${document.originalFileName ?? ''}`.toLowerCase())),
    ...snapshot.instructions
      .filter((instruction) => instruction.category === 'LEGAL' || instruction.category === 'LEGACY' || /will|testament/.test(`${instruction.title} ${instruction.instructionText}`.toLowerCase()))
      .map(instructionCitation),
  ];
}

function educationCitations(snapshot: FamilySnapshot, includeChildren: boolean): AskCitation[] {
  return [
    ...(includeChildren ? childCitations(snapshot) : []),
    ...documentCitations(snapshot, (document) => document.documentType === 'EDUCATION'),
  ];
}

function legacyCitations(snapshot: FamilySnapshot): AskCitation[] {
  if (!snapshot.legacy) return [];
  return [{
    entityType: 'LEGACY',
    entityId: snapshot.legacy.id,
    title: 'Legacy release rule',
    detail: snapshot.legacy.status.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()),
    phone: null,
    vaultGroupId: null,
  }];
}

function textCitations(snapshot: FamilySnapshot, pattern: RegExp): AskCitation[] {
  return [
    ...snapshot.documents
      .filter((document) => pattern.test(`${document.fileName} ${document.originalFileName ?? ''} ${document.documentType ?? ''}`.toLowerCase()))
      .map(documentCitation),
    ...snapshot.instructions
      .filter((instruction) => pattern.test(`${instruction.title} ${instruction.instructionText} ${instruction.category}`.toLowerCase()))
      .map(instructionCitation),
    ...snapshot.contacts
      .filter((contact) => pattern.test(`${contact.contactName ?? ''} ${contact.email ?? ''}`.toLowerCase()))
      .map((contact) => ({
        entityType: 'EMERGENCY_CONTACT' as const,
        entityId: contact.id,
        title: contact.contactName?.trim() || 'Emergency contact',
        detail: contact.phone,
        phone: contact.phone,
        vaultGroupId: null,
      })),
    ...snapshot.assets
      .filter((asset) => pattern.test(`${asset.assetName} ${asset.institutionName ?? ''} ${asset.notes ?? ''}`.toLowerCase()))
      .map(assetCitation),
  ];
}

function memberCitations(
  snapshot: FamilySnapshot,
  match: (member: FamilySnapshot['members'][number]) => boolean,
): AskCitation[] {
  return snapshot.members.filter(match).map((member) => ({
    entityType: 'FAMILY_MEMBER',
    entityId: member.id,
    title: member.fullName,
    detail: [member.relationship.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()), member.mobile].filter(Boolean).join(' · ') || null,
    phone: member.mobile,
    vaultGroupId: null,
  }));
}

function documentCitations(
  snapshot: FamilySnapshot,
  match: (document: FamilySnapshot['documents'][number]) => boolean,
): AskCitation[] {
  return snapshot.documents.filter(match).map(documentCitation);
}

function assetCitations(
  snapshot: FamilySnapshot,
  match: (asset: FamilySnapshot['assets'][number]) => boolean,
): AskCitation[] {
  return snapshot.assets.filter(match).map(assetCitation);
}

function documentCitation(document: FamilySnapshot['documents'][number]): AskCitation {
  return {
    entityType: 'DOCUMENT',
    entityId: document.id,
    title: document.fileName,
    detail: document.documentType ? `${document.documentType.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())} document` : 'Document',
    phone: null,
    vaultGroupId: vaultGroupForDocument(document.documentType),
  };
}

function assetCitation(asset: FamilySnapshot['assets'][number]): AskCitation {
  return {
    entityType: 'ASSET',
    entityId: asset.id,
    title: asset.assetName,
    detail: [asset.assetType.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()), asset.institutionName].filter(Boolean).join(' · ') || null,
    phone: null,
    vaultGroupId: vaultGroupForAsset(asset.assetType),
  };
}

function instructionCitation(instruction: FamilySnapshot['instructions'][number]): AskCitation {
  return {
    entityType: 'INSTRUCTION',
    entityId: instruction.id,
    title: instruction.title,
    detail: `${instruction.category.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())} instruction`,
    phone: null,
    vaultGroupId: null,
  };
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

function isSharedAsset(asset: { visibility: string; familyAccessible: boolean | null }): boolean {
  return asset.visibility === 'SHARED' || asset.visibility === 'HOUSEHOLD' || asset.familyAccessible === true;
}

function isSharedDocument(document: { visibility: string; isSharedWithFamily: boolean | null }): boolean {
  return document.visibility === 'SHARED' || document.visibility === 'HOUSEHOLD' || document.isSharedWithFamily === true;
}
