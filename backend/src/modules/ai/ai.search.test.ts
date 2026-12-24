import assert from 'node:assert/strict';
import test from 'node:test';
import { rankCitations } from './ai.search.js';
import type { FamilySnapshot } from './family-snapshot.js';

const snapshot = fixture();

const cases: Array<{
  query: string;
  topic: string | null;
  expectTitles: string[];
  rejectTitles?: string[];
}> = [
  { query: 'emergency contacts', topic: 'emergency', expectTitles: ['Parent One', 'Neighbor'] },
  { query: 'insurance', topic: 'insurance', expectTitles: ['Health Policy', 'insurance.pdf'] },
  { query: 'will', topic: 'will', expectTitles: ['will.pdf', 'Family will'] },
  { query: 'property', topic: 'property', expectTitles: ['Family Home', 'deed.pdf'] },
  { query: 'bank account', topic: 'banking', expectTitles: ['Shared Savings', 'Private Savings'] },
  { query: 'school', topic: 'school', expectTitles: ['Child One', 'Minor One', 'report.pdf'], rejectTitles: ['Adult Other'] },
  { query: 'pet', topic: 'pets', expectTitles: ['pet-card.pdf', 'Pet care'] },
  { query: 'passport', topic: 'travel', expectTitles: ['passport.pdf', 'visa.pdf'] },
  { query: 'Who are our guardians and parents?', topic: 'emergency', expectTitles: ['Parent One'], rejectTitles: ['Child One'] },
  { query: 'Where are the medical documents?', topic: 'emergency', expectTitles: ['medical.pdf'] },
  { query: 'Which emergency contacts have a phone number?', topic: 'emergency', expectTitles: ['Parent One', 'Neighbor'] },
  { query: 'Which insurance policies are saved?', topic: 'insurance', expectTitles: ['Health Policy'] },
  { query: 'Where is the insurance document?', topic: 'insurance', expectTitles: ['insurance.pdf'] },
  { query: 'Which insurer is on file?', topic: 'insurance', expectTitles: ['Health Policy'] },
  { query: 'Where is the family will?', topic: 'will', expectTitles: ['will.pdf', 'Family will'] },
  { query: 'Who is the executor?', topic: 'will', expectTitles: ['Executor One'], rejectTitles: ['Parent One'] },
  { query: 'What legacy release rule is saved?', topic: 'will', expectTitles: ['Legacy release rule'] },
  { query: 'Which property records are saved?', topic: 'property', expectTitles: ['Family Home'] },
  { query: 'Where are the property documents?', topic: 'property', expectTitles: ['deed.pdf'] },
  { query: 'Which loans are on file?', topic: 'property', expectTitles: ['Home Loan'] },
  { query: 'Which bank accounts are saved?', topic: 'banking', expectTitles: ['Shared Savings', 'Private Savings'] },
  { query: 'Where are the banking documents?', topic: 'banking', expectTitles: ['statement.pdf'] },
  { query: 'Which accounts are shared with the family?', topic: 'banking', expectTitles: ['Shared Savings'], rejectTitles: ['Private Savings'] },
  { query: 'Where are the school documents?', topic: 'school', expectTitles: ['report.pdf'], rejectTitles: ['Child One'] },
  { query: 'Which children are in the family?', topic: 'school', expectTitles: ['Child One', 'Minor One'], rejectTitles: ['Adult Other', 'Parent One'] },
  { query: 'Which education records are saved?', topic: 'school', expectTitles: ['report.pdf'] },
  { query: 'Where are the pet records?', topic: 'pets', expectTitles: ['pet-card.pdf', 'Pet care'] },
  { query: 'Who is the vet?', topic: 'pets', expectTitles: ['Vet Clinic'] },
  { query: 'Which vaccination records are saved?', topic: 'pets', expectTitles: ['pet-card.pdf'] },
  { query: 'Where are the passports saved?', topic: 'travel', expectTitles: ['passport.pdf'] },
  { query: 'Which identity documents are on file?', topic: 'travel', expectTitles: ['passport.pdf', 'visa.pdf'] },
  { query: 'Which travel documents are shared?', topic: 'travel', expectTitles: ['passport.pdf'], rejectTitles: ['visa.pdf'] },
  { query: 'Who are our emergency contacts?', topic: null, expectTitles: ['Parent One', 'Neighbor'] },
  { query: 'Where are medical documents saved?', topic: null, expectTitles: ['medical.pdf'] },
  { query: 'Which insurance policies are on file?', topic: null, expectTitles: ['Health Policy'] },
  { query: 'Who is the guardian for the children?', topic: null, expectTitles: ['Parent One'], rejectTitles: ['Child One', 'Minor One'] },
  { query: 'Where is the family will?', topic: null, expectTitles: ['will.pdf', 'Family will'] },
  { query: 'Which bank accounts are saved?', topic: null, expectTitles: ['Shared Savings', 'Private Savings'] },
  { query: 'What is the family emergency profile?', topic: 'emergency', expectTitles: ['Family emergency profile'] },
  { query: 'Who is marked as an emergency contact?', topic: 'emergency', expectTitles: ['Parent One'], rejectTitles: ['Child One'] },
  { query: 'Which family members have a phone number?', topic: 'emergency', expectTitles: ['Parent One', 'Executor One', 'Spouse One'], rejectTitles: ['Child One'] },
  { query: 'Where are the emergency instructions?', topic: 'emergency', expectTitles: ['Call neighbors'] },
  { query: 'Who is the spouse in the family?', topic: 'emergency', expectTitles: ['Spouse One'], rejectTitles: ['Parent One'] },
  { query: 'Which insurance documents are saved?', topic: 'insurance', expectTitles: ['insurance.pdf'], rejectTitles: ['Health Policy'] },
  { query: 'Which insurance records are shared?', topic: 'insurance', expectTitles: ['Shared Policy'], rejectTitles: ['Health Policy'] },
  { query: 'Where are the insurance instructions?', topic: 'insurance', expectTitles: ['Renew health cover'] },
  { query: 'Which insurance policies have a company name?', topic: 'insurance', expectTitles: ['Health Policy'] },
  { query: 'Which insurance records can the family see?', topic: 'insurance', expectTitles: ['Shared Policy'] },
  { query: 'Which health insurance is on file?', topic: 'insurance', expectTitles: ['Health Policy'] },
  { query: 'Where are the legal documents?', topic: 'will', expectTitles: ['will.pdf'] },
  { query: 'Which legal instructions are saved?', topic: 'will', expectTitles: ['Family will'] },
  { query: 'Who is the trusted helper?', topic: 'will', expectTitles: ['Executor One'] },
  { query: 'Which legacy instructions are saved?', topic: 'will', expectTitles: ['Legacy notes'] },
  { query: 'Where is the testament saved?', topic: 'will', expectTitles: ['will.pdf', 'Family will'] },
  { query: 'Which will documents are on file?', topic: 'will', expectTitles: ['will.pdf'] },
  { query: 'What is the status of the legacy plan?', topic: 'will', expectTitles: ['Legacy release rule'] },
  { query: 'Which mortgages are on file?', topic: 'property', expectTitles: ['Home Loan'] },
  { query: 'Which property records are shared?', topic: 'property', expectTitles: ['Family Home'], rejectTitles: ['deed.pdf'] },
  { query: 'Where are the property instructions?', topic: 'property', expectTitles: ['House papers'] },
  { query: 'Which home records are saved?', topic: 'property', expectTitles: ['Family Home', 'deed.pdf'] },
  { query: 'Which property assets are saved?', topic: 'property', expectTitles: ['Family Home'], rejectTitles: ['deed.pdf'] },
  { query: 'Which deeds are on file?', topic: 'property', expectTitles: ['deed.pdf'] },
  { query: 'Which loan records are saved?', topic: 'property', expectTitles: ['Home Loan'] },
  { query: 'Which banks are on file?', topic: 'banking', expectTitles: ['Shared Savings', 'Private Savings'] },
  { query: 'Where are the banking instructions?', topic: 'banking', expectTitles: ['Bank locker'] },
  { query: 'Which investments are saved?', topic: 'banking', expectTitles: ['Index Fund'] },
  { query: 'Which accounts have a bank name?', topic: 'banking', expectTitles: ['Shared Savings'] },
  { query: 'Which banking records are saved?', topic: 'banking', expectTitles: ['Shared Savings'] },
  { query: 'Which shared bank documents are saved?', topic: 'banking', expectTitles: ['shared-statement.pdf'], rejectTitles: ['statement.pdf'] },
  { query: 'Which gold records are saved?', topic: 'banking', expectTitles: ['Gold coins'] },
  { query: 'Which minors are in the family?', topic: 'school', expectTitles: ['Child One', 'Minor One'], rejectTitles: ['Adult Other'] },
  { query: 'Which kids are in the family?', topic: 'school', expectTitles: ['Child One', 'Minor One'] },
  { query: 'Where are the education documents?', topic: 'school', expectTitles: ['report.pdf'] },
  { query: 'Which school records are shared?', topic: 'school', expectTitles: ['shared-report.pdf'], rejectTitles: ['report.pdf'] },
  { query: 'Who are the children in the household?', topic: 'school', expectTitles: ['Child One', 'Minor One'] },
  { query: 'Which student records are saved?', topic: 'school', expectTitles: ['report.pdf'] },
  { query: 'Which education documents are shared?', topic: 'school', expectTitles: ['shared-report.pdf'] },
  { query: 'Where are the pet documents?', topic: 'pets', expectTitles: ['pet-card.pdf'] },
  { query: 'Which pet instructions are saved?', topic: 'pets', expectTitles: ['Feed the dog'] },
  { query: 'Who is the veterinarian?', topic: 'pets', expectTitles: ['Vet Clinic'] },
  { query: 'Which pet care records are saved?', topic: 'pets', expectTitles: ['Pet care'] },
  { query: 'Are there any pet records?', topic: 'pets', expectTitles: ['pet-card.pdf'] },
  { query: 'Which vaccination documents are saved?', topic: 'pets', expectTitles: ['pet-card.pdf'] },
  { query: 'Where are the pet care notes?', topic: 'pets', expectTitles: ['Pet care'] },
  { query: 'Where are the visa documents?', topic: 'travel', expectTitles: ['visa.pdf'], rejectTitles: ['passport.pdf'] },
  { query: 'Which passports are shared?', topic: 'travel', expectTitles: ['passport.pdf'], rejectTitles: ['visa.pdf'] },
  { query: 'Where are the identity documents saved?', topic: 'travel', expectTitles: ['passport.pdf', 'visa.pdf'] },
  { query: 'Which travel records are saved?', topic: 'travel', expectTitles: ['passport.pdf'] },
  { query: 'Where is the passport document?', topic: 'travel', expectTitles: ['passport.pdf'] },
  { query: 'Which travel documents are on file?', topic: 'travel', expectTitles: ['visa.pdf'] },
  { query: 'Which identity documents are shared?', topic: 'travel', expectTitles: ['passport.pdf'], rejectTitles: ['visa.pdf'] },
  { query: 'Who is in our family?', topic: null, expectTitles: ['Parent One', 'Spouse One', 'Child One'] },
  { query: 'Where are the vehicle documents?', topic: null, expectTitles: ['rc.pdf'] },
];

test('answers every Ask AI topic chip, related question, and general question', () => {
  for (const item of cases) {
    const titles = rankCitations(snapshot, item.query, item.topic).map((citation) => citation.title);
    for (const title of item.expectTitles) {
      assert.ok(titles.includes(title), `${item.query} should include ${title}, got ${titles.join(', ') || 'none'}`);
    }
    for (const title of item.rejectTitles ?? []) {
      assert.equal(titles.includes(title), false, `${item.query} should not include ${title}, got ${titles.join(', ')}`);
    }
  }
});

function fixture(): FamilySnapshot {
  return {
    assets: [
      asset('ins-1', 'INSURANCE', 'Health Policy', 'Acme', 'PRIVATE', false),
      asset('prop-1', 'PROPERTY', 'Family Home', null, 'HOUSEHOLD', true),
      asset('loan-1', 'LOAN', 'Home Loan', 'Bank', 'PRIVATE', false),
      asset('bank-shared', 'BANK_ACCOUNT', 'Shared Savings', 'Kotak', 'SHARED', true),
      asset('bank-private', 'BANK_ACCOUNT', 'Private Savings', 'Kotak', 'PRIVATE', false),
      asset('pet-1', 'OTHER', 'Pet care', null, 'HOUSEHOLD', true),
      asset('ins-shared', 'INSURANCE', 'Shared Policy', 'Acme', 'SHARED', true),
      asset('invest-1', 'INVESTMENT', 'Index Fund', 'Broker', 'PRIVATE', false),
      asset('gold-1', 'GOLD', 'Gold coins', null, 'PRIVATE', false),
      asset('emerg-1', 'EMERGENCY_INFO', 'Family emergency profile', null, 'HOUSEHOLD', true),
    ],
    members: [
      member('parent-1', 'Parent One', 'PARENT', { isGuardian: true, isEmergencyContact: true, mobile: '9000000001' }),
      member('spouse-1', 'Spouse One', 'SPOUSE', { mobile: '9000000005' }),
      member('exec-1', 'Executor One', 'SIBLING', { isExecutor: true, mobile: '9000000002' }),
      member('child-1', 'Child One', 'CHILD', {}),
      member('minor-1', 'Minor One', 'OTHER', { dateOfBirth: new Date('2018-06-01') }),
      member('adult-1', 'Adult Other', 'OTHER', { dateOfBirth: new Date('1990-06-01') }),
    ],
    documents: [
      document('doc-med', 'medical.pdf', 'MEDICAL', 'PRIVATE', false),
      document('doc-ins', 'insurance.pdf', 'INSURANCE', 'PRIVATE', false),
      document('doc-will', 'will.pdf', 'LEGAL', 'PRIVATE', false),
      document('doc-deed', 'deed.pdf', 'PROPERTY', 'PRIVATE', false),
      document('doc-bank', 'statement.pdf', 'BANKING', 'PRIVATE', false),
      document('doc-bank-shared', 'shared-statement.pdf', 'BANKING', 'SHARED', true),
      document('doc-school', 'report.pdf', 'EDUCATION', 'PRIVATE', false),
      document('doc-school-shared', 'shared-report.pdf', 'EDUCATION', 'SHARED', true),
      document('doc-pass', 'passport.pdf', 'IDENTITY', 'SHARED', true),
      document('doc-visa', 'visa.pdf', 'IDENTITY', 'PRIVATE', false),
      document('doc-pet', 'pet-card.pdf', 'OTHER', 'HOUSEHOLD', true, 'Pet vaccination card'),
      document('doc-vehicle', 'rc.pdf', 'VEHICLE', 'PRIVATE', false),
    ],
    instructions: [
      { id: 'ins-will', category: 'LEGAL', title: 'Family will', instructionText: 'The family will is in the vault.' },
      { id: 'ins-emerg', category: 'EMERGENCY', title: 'Call neighbors', instructionText: 'Call the neighbors first.' },
      { id: 'ins-cover', category: 'INSURANCE', title: 'Renew health cover', instructionText: 'Renew the policy each April.' },
      { id: 'ins-legacy', category: 'LEGACY', title: 'Legacy notes', instructionText: 'Keep the plan up to date.' },
      { id: 'ins-house', category: 'PROPERTY', title: 'House papers', instructionText: 'The deed is in the vault.' },
      { id: 'ins-bank', category: 'BANKING', title: 'Bank locker', instructionText: 'The locker key is at home.' },
      { id: 'ins-pet', category: 'OTHER', title: 'Feed the dog', instructionText: 'Feed the pet twice a day.' },
    ],
    contacts: [
      { id: 'contact-1', familyMemberId: null, contactName: 'Neighbor', phone: '9000000003', email: null, contactType: null, address: null, priorityOrder: null, isDeleted: false },
      { id: 'contact-vet', familyMemberId: null, contactName: 'Vet Clinic', phone: '9000000004', email: null, contactType: null, address: null, priorityOrder: null, isDeleted: false },
    ],
    archivedMemberIds: [],
    confidential: [],
    legacy: { id: 'legacy-1', status: 'ACTIVE' },
    nominees: [],
  };
}

function asset(
  id: string,
  assetType: FamilySnapshot['assets'][number]['assetType'],
  assetName: string,
  institutionName: string | null,
  visibility: FamilySnapshot['assets'][number]['visibility'],
  familyAccessible: boolean,
): FamilySnapshot['assets'][number] {
  return {
    id,
    assetType,
    assetName,
    institutionName,
    notes: null,
    policyNumber: null,
    helpline: null,
    renewalDate: null,
    familyAccessible,
    visibility,
    ownerMemberId: null,
    createdByUserId: 'user-1',
  };
}

function member(
  id: string,
  fullName: string,
  relationship: FamilySnapshot['members'][number]['relationship'],
  extra: Partial<FamilySnapshot['members'][number]>,
): FamilySnapshot['members'][number] {
  return {
    id,
    userId: extra.userId ?? null,
    fullName,
    nickname: null,
    mobile: extra.mobile ?? null,
    email: null,
    relationship,
    dateOfBirth: extra.dateOfBirth ?? null,
    isGuardian: extra.isGuardian ?? false,
    isEmergencyContact: extra.isEmergencyContact ?? false,
    isExecutor: extra.isExecutor ?? false,
    emergencyOptOut: false,
    isDeleted: false,
  };
}

function document(
  id: string,
  fileName: string,
  documentType: FamilySnapshot['documents'][number]['documentType'],
  visibility: FamilySnapshot['documents'][number]['visibility'],
  isSharedWithFamily: boolean,
  originalFileName = fileName,
): FamilySnapshot['documents'][number] {
  return {
    id,
    fileName,
    originalFileName,
    documentType,
    assetId: null,
    isSharedWithFamily,
    visibility,
    uploadedById: 'user-1',
    createdByUserId: 'user-1',
    ownerMemberId: null,
  };
}
