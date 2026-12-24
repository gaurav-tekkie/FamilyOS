export const SCORING_VERSION = 3;

export type DimensionStatus = 'assessed' | 'not_applicable' | 'insufficient' | 'not_assessed';
export type CoverageState = 'recorded' | 'unknown';

export type AssetType =
  | 'BANK_ACCOUNT'
  | 'INVESTMENT'
  | 'INSURANCE'
  | 'LOAN'
  | 'PROPERTY'
  | 'GOLD'
  | 'DOCUMENT'
  | 'EMERGENCY_INFO'
  | 'OTHER';

export type DocumentationNeed = 'required' | 'optional' | 'not_applicable';

/** Category policy for supporting documents. Optional and not-applicable records stay out of the denominator. */
export const DOCUMENTATION_POLICY: Record<AssetType, DocumentationNeed> = {
  BANK_ACCOUNT: 'optional',
  INVESTMENT: 'optional',
  INSURANCE: 'required',
  LOAN: 'optional',
  PROPERTY: 'required',
  GOLD: 'optional',
  DOCUMENT: 'required',
  EMERGENCY_INFO: 'not_applicable',
  OTHER: 'optional',
};

const FINANCIAL_TYPES = new Set<AssetType>(['BANK_ACCOUNT', 'INVESTMENT', 'INSURANCE', 'LOAN', 'PROPERTY', 'GOLD']);

export type ExpiryNeed = 'required' | 'optional';

/** Expiry is required only for document types that always expire. Vehicle papers are mixed, so expiry stays optional. */
export const DOCUMENT_EXPIRY_POLICY: Record<string, ExpiryNeed> = {
  VEHICLE: 'optional',
  INSURANCE: 'optional',
  PROPERTY: 'optional',
  IDENTITY: 'optional',
  BANKING: 'optional',
  LEGAL: 'optional',
  MEDICAL: 'optional',
  EDUCATION: 'optional',
  OTHER: 'optional',
};

export type ScoreAsset = {
  id: string;
  createdByUserId: string;
  assetType: AssetType;
  institutionName: string | null;
  notes: string | null;
  documentAvailable: boolean;
  familyAccessible: boolean;
  visibility: 'PRIVATE' | 'SHARED' | 'HOUSEHOLD' | 'LEGACY';
  lastReviewedAt: Date | null;
  nomineeCount: number;
  hasStoredFile: boolean;
  legacyPrepared: boolean;
};

export type ScoreDocument = {
  id: string;
  createdByUserId: string;
  assetId: string | null;
  documentType: string | null;
  hasStoredFile: boolean;
  expiryDate: Date | null;
  visibility: 'PRIVATE' | 'SHARED' | 'HOUSEHOLD' | 'LEGACY';
  shared: boolean;
  lastReviewedAt: Date | null;
  legacyPrepared: boolean;
};

export type ScoreMember = {
  id: string;
  userId: string | null;
  relationship: string;
  dateOfBirth: Date | null;
  accessLevel: number;
  isExecutor: boolean;
  isGuardian: boolean;
  isEmergencyContact: boolean;
  emergencyOptOut: boolean;
};

export type ScoreMembership = {
  userId: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
};

export type ScorePlan = {
  ownerUserId: string;
  confirmedAt: Date | null;
  helperMemberIds: string[];
  recipientCount: number;
  eligibleItemCount: number;
  onHold: boolean;
};

export type ScoreInputData = {
  assets: ScoreAsset[];
  documents: ScoreDocument[];
  members: ScoreMember[];
  memberships: ScoreMembership[];
  plans: ScorePlan[];
  emergencyContactCount: number;
  now?: Date;
};

export type DimensionResult = {
  key: 'visibilityScore' | 'documentationScore' | 'familyAccessScore' | 'financialHygieneScore' | 'continuityScore';
  label: string;
  score: number | null;
  status: DimensionStatus;
  note: string;
};

export type CoverageItem = {
  key: 'insurance' | 'property' | 'loans' | 'investments' | 'emergency' | 'continuity';
  label: string;
  state: CoverageState;
};

export type ReadinessScore = {
  scoringVersion: number;
  overallScore: number | null;
  partialScore: number | null;
  assessmentComplete: boolean;
  visibilityScore: number | null;
  documentationScore: number | null;
  familyAccessScore: number | null;
  financialHygieneScore: number | null;
  continuityScore: number | null;
  dimensions: DimensionResult[];
  coverage: CoverageItem[];
  criticalGaps: string[];
};

export function scoreReadiness(input: ScoreInputData): ReadinessScore {
  const now = input.now ?? new Date();
  const dimensions = [
    scoreVisibility(input),
    scoreDocumentation(input),
    scoreFamilyAccess(input, now),
    scoreFinancial(input),
    scoreContinuity(input, now),
  ];
  const assessed = dimensions.filter((item) => item.status === 'assessed' && item.score != null);
  const blocked = dimensions.some((item) => item.status === 'insufficient' || item.status === 'not_assessed');
  const partialScore = assessed.length === 0 ? null : round(assessed.reduce((sum, item) => sum + (item.score ?? 0), 0) / assessed.length);
  const byKey = Object.fromEntries(dimensions.map((item) => [item.key, item.score]));
  return {
    scoringVersion: SCORING_VERSION,
    overallScore: blocked || assessed.length === 0 ? null : partialScore,
    partialScore,
    assessmentComplete: !blocked && assessed.length > 0,
    visibilityScore: byKey.visibilityScore ?? null,
    documentationScore: byKey.documentationScore ?? null,
    familyAccessScore: byKey.familyAccessScore ?? null,
    financialHygieneScore: byKey.financialHygieneScore ?? null,
    continuityScore: byKey.continuityScore ?? null,
    dimensions,
    coverage: coverage(input),
    criticalGaps: criticalGaps(input, dimensions, now),
  };
}

function scoreVisibility(input: ScoreInputData): DimensionResult {
  if (input.assets.length === 0 && input.documents.length === 0) {
    return dimension('visibilityScore', 'Information Access', null, 'insufficient', 'No records are filed yet, so access has not been assessed.');
  }
  const records = [
    ...input.assets.map((asset) => accessDecision(asset.familyAccessible, asset.visibility, asset.lastReviewedAt, asset.legacyPrepared)),
    ...input.documents.filter((document) => !document.assetId).map((document) => accessDecision(document.shared, document.visibility, document.lastReviewedAt, document.legacyPrepared)),
  ];
  const unknown = records.filter((item) => item === 'unknown').length;
  const decided = records.length - unknown;
  if (decided === 0) {
    return dimension('visibilityScore', 'Information Access', null, 'insufficient', 'Open a private record and confirm who can access it. Sharing is optional.');
  }
  if (unknown > 0) {
    return dimension('visibilityScore', 'Information Access', null, 'insufficient', 'Some records still need an access choice. Open each private record and confirm who can see it. Sharing is optional.');
  }
  const prepared = records.filter((item) => item === 'prepared').length;
  return dimension(
    'visibilityScore',
    'Information Access',
    ratio(prepared, decided),
    'assessed',
    'Each filed record has a saved access choice. Private records stay private.',
  );
}

function accessDecision(shared: boolean, visibility: ScoreAsset['visibility'], reviewedAt: Date | null, legacyPrepared: boolean): 'prepared' | 'unknown' {
  if (shared || visibility === 'HOUSEHOLD' || visibility === 'SHARED' || visibility === 'LEGACY') return 'prepared';
  if (reviewedAt || legacyPrepared) return 'prepared';
  return 'unknown';
}

function scoreDocumentation(input: ScoreInputData): DimensionResult {
  const required = input.assets.filter((asset) => DOCUMENTATION_POLICY[asset.assetType] === 'required');
  const documented = required.filter((asset) => asset.documentAvailable || asset.hasStoredFile).length;
  if (required.length === 0) {
    return dimension('documentationScore', 'Important Documents', null, 'not_applicable', 'None of the filed records require a supporting document.');
  }
  return dimension(
    'documentationScore',
    'Important Documents',
    ratio(documented, required.length),
    'assessed',
    documented === required.length ? 'Required documents are filed.' : 'Insurance, property, and document records still need their supporting file.',
  );
}

function scoreFamilyAccess(input: ScoreInputData, now: Date): DimensionResult {
  if (input.members.length === 0 && input.memberships.length === 0) {
    return dimension('familyAccessScore', 'Family Access', null, 'insufficient', 'Household access has not been set up.');
  }
  const owners = input.memberships.filter((item) => item.role === 'OWNER');
  const backup = input.memberships.some((item) => item.role === 'ADMIN' && !owners.some((owner) => owner.userId === item.userId))
    || input.members.some((member) => member.accessLevel >= 4 && member.userId && !owners.some((owner) => owner.userId === member.userId) && !isDependent(member, now));
  const emergency = input.emergencyContactCount > 0 || input.members.some((member) => member.isEmergencyContact && !member.emergencyOptOut);
  const unresolvedAdults = input.members.filter((member) => !isDependent(member, now) && member.accessLevel === 0 && !owners.some((owner) => owner.userId === member.userId)).length;
  const checks = [owners.length > 0, backup, emergency, unresolvedAdults === 0];
  return dimension(
    'familyAccessScore',
    'Family Access',
    ratio(checks.filter(Boolean).length, checks.length),
    'assessed',
    backup ? 'Household access is arranged without giving everyone full access.' : 'Open Family, tap a trusted adult, and set Full Access / Co-Admin. That person becomes the backup administrator. Children can keep limited access.',
  );
}

function scoreFinancial(input: ScoreInputData): DimensionResult {
  const records = input.assets.filter((asset) => FINANCIAL_TYPES.has(asset.assetType));
  const vehicles = input.documents.filter((document) => document.documentType === 'VEHICLE' && !document.assetId);
  const total = records.length + vehicles.length;
  if (total === 0) {
    return dimension('financialHygieneScore', 'Financial Organization', null, 'not_applicable', 'No financial records are filed yet.');
  }
  const ready = records.filter(financialReady).length + vehicles.filter(vehicleReady).length;
  return dimension(
    'financialHygieneScore',
    'Financial Organization',
    ratio(ready, total),
    'assessed',
    ready === total ? 'The essential details are filled in.' : financialMissing(input).join(' '),
  );
}

function financialMissing(input: ScoreInputData): string[] {
  const missing: string[] = [];
  if (input.assets.some((asset) => (asset.assetType === 'BANK_ACCOUNT' || asset.assetType === 'INVESTMENT') && !asset.institutionName?.trim())) {
    missing.push('A bank or investment record is missing the institution name. Open Vault, edit the record, and fill Institution.');
  }
  if (input.assets.some((asset) => asset.assetType === 'LOAN' && !asset.institutionName?.trim())) {
    missing.push('A loan is missing the lender name. Open Vault, edit the loan, and fill Institution.');
  }
  if (input.assets.some((asset) => asset.assetType === 'INSURANCE' && !asset.institutionName?.trim())) {
    missing.push('An insurance record is missing the insurer name. Open Vault, edit the record, and fill Institution.');
  }
  if (input.assets.some((asset) => asset.assetType === 'INSURANCE' && asset.nomineeCount === 0)) {
    missing.push('An insurance record is missing a nominee. Open Vault, open the insurance record, and add a nominee.');
  }
  if (input.assets.some((asset) => asset.assetType === 'PROPERTY' && !asset.documentAvailable && !asset.hasStoredFile && !asset.notes?.trim())) {
    missing.push('A property record is missing ownership notes or a supporting file. Open Vault and add one of those.');
  }
  if (input.assets.some((asset) => asset.assetType === 'GOLD' && !asset.institutionName?.trim() && !asset.notes?.trim())) {
    missing.push('A gold record is missing the holder or a short note. Open Vault and add Institution or notes.');
  }
  if (input.documents.some((document) => document.documentType === 'VEHICLE' && !document.assetId && !document.hasStoredFile)) {
    missing.push('A vehicle record is missing its file. Open Vault and attach the document. An expiry date is optional.');
  }
  return missing;
}

function vehicleReady(document: ScoreDocument): boolean {
  if (!document.hasStoredFile) return false;
  if (DOCUMENT_EXPIRY_POLICY[document.documentType ?? ''] === 'required') return document.expiryDate != null;
  return true;
}

function financialReady(asset: ScoreAsset): boolean {
  const institution = Boolean(asset.institutionName?.trim());
  if (asset.assetType === 'BANK_ACCOUNT' || asset.assetType === 'INVESTMENT' || asset.assetType === 'LOAN') return institution;
  if (asset.assetType === 'INSURANCE') return institution && asset.nomineeCount > 0;
  if (asset.assetType === 'PROPERTY') return asset.documentAvailable || asset.hasStoredFile || Boolean(asset.notes?.trim());
  return Boolean(asset.institutionName?.trim() || asset.notes?.trim());
}

function scoreContinuity(input: ScoreInputData, now: Date): DimensionResult {
  const owners = input.memberships.filter((item) => item.role === 'OWNER').map((item) => item.userId);
  const planOwners = [...new Set([...owners, ...input.plans.map((plan) => plan.ownerUserId)])];
  if (planOwners.length === 0) {
    return dimension('continuityScore', 'Family Continuity', null, 'insufficient', 'No personal Legacy plan can be assessed yet.');
  }
  const scores = planOwners.map((ownerId) => planScore(ownerId, input, now));
  const known = scores.filter((item) => item != null) as number[];
  if (known.length === 0) {
    return dimension('continuityScore', 'Family Continuity', null, 'insufficient', 'Legacy preparedness could not be confirmed from the saved plan.');
  }
  return dimension(
    'continuityScore',
    'Family Continuity',
    round(known.reduce((sum, value) => sum + value, 0) / known.length),
    known.length === scores.length ? 'assessed' : 'insufficient',
    'Each adult keeps a separate Legacy plan. A saved rule does not release any information.',
  );
}

function planScore(ownerId: string, input: ScoreInputData, now: Date): number | null {
  const plan = input.plans.find((item) => item.ownerUserId === ownerId);
  const helpers = (plan?.helperMemberIds ?? [])
    .map((id) => input.members.find((member) => member.id === id))
    .filter((member): member is ScoreMember => Boolean(member));
  const eligibleHelper = helpers.some((member) => member.userId && member.userId !== ownerId && !isDependent(member, now))
    || input.members.some((member) => (member.isExecutor || member.isGuardian) && member.userId !== ownerId && !isDependent(member, now));
  const confirmed = Boolean(plan?.confirmedAt);
  const recipientsApplicable = (plan?.eligibleItemCount ?? 0) > 0;
  const recipientsReady = recipientsApplicable && (plan?.recipientCount ?? 0) >= (plan?.eligibleItemCount ?? 0);
  const checksReady = confirmed && eligibleHelper && !plan?.onHold;
  const checks: { applicable: boolean; met: boolean; known: boolean }[] = [
    { applicable: true, met: eligibleHelper, known: true },
    { applicable: true, met: confirmed, known: true },
    { applicable: recipientsApplicable, met: recipientsReady, known: true },
    { applicable: Boolean(plan), met: checksReady, known: !plan || helpers.length === (plan?.helperMemberIds.length ?? 0) || eligibleHelper },
  ];
  if (checks.some((item) => item.applicable && !item.known)) return null;
  const applicable = checks.filter((item) => item.applicable);
  if (applicable.length === 0) return null;
  return ratio(applicable.filter((item) => item.met).length, applicable.length);
}

function coverage(input: ScoreInputData): CoverageItem[] {
  const hasAsset = (type: AssetType) => input.assets.some((asset) => asset.assetType === type);
  const hasDocument = (type: string) => input.documents.some((document) => document.documentType === type);
  return [
    { key: 'insurance', label: 'Insurance', state: hasAsset('INSURANCE') || hasDocument('INSURANCE') ? 'recorded' : 'unknown' },
    { key: 'property', label: 'Property', state: hasAsset('PROPERTY') || hasDocument('PROPERTY') ? 'recorded' : 'unknown' },
    { key: 'loans', label: 'Loans', state: hasAsset('LOAN') ? 'recorded' : 'unknown' },
    { key: 'investments', label: 'Investments', state: hasAsset('INVESTMENT') ? 'recorded' : 'unknown' },
    { key: 'emergency', label: 'Emergency contacts', state: input.emergencyContactCount > 0 || input.members.some((member) => member.isEmergencyContact && !member.emergencyOptOut) ? 'recorded' : 'unknown' },
    { key: 'continuity', label: 'Continuity arrangement', state: input.plans.some((plan) => plan.confirmedAt) || input.members.some((member) => member.isExecutor || member.isGuardian) ? 'recorded' : 'unknown' },
  ];
}

function criticalGaps(input: ScoreInputData, dimensions: DimensionResult[], now: Date): string[] {
  const gaps: string[] = [];
  const visibility = dimensions.find((item) => item.key === 'visibilityScore');
  if (visibility?.status === 'insufficient' && (input.assets.length > 0 || input.documents.length > 0)) {
    gaps.push('Some private records still need an access choice. They are not shared automatically.');
  }
  const owners = input.memberships.filter((item) => item.role === 'OWNER');
  const backup = input.memberships.some((item) => item.role === 'ADMIN')
    || input.members.some((member) => member.accessLevel >= 4 && member.userId && !owners.some((owner) => owner.userId === member.userId) && !isDependent(member, now));
  if (owners.length > 0 && !backup) gaps.push('No backup administrator is designated. Open Family, tap a trusted adult, and set Full Access / Co-Admin.');
  gaps.push(...financialMissing(input));
  if (input.plans.some((plan) => !plan.confirmedAt)) gaps.push('A Legacy plan is saved but not confirmed. Nothing has been released.');
  if (input.plans.some((plan) => plan.eligibleItemCount > 0 && plan.recipientCount === 0)) gaps.push('A Legacy plan has no recipients yet.');
  const missingPolicy = input.assets.some((asset) => asset.assetType === 'INSURANCE' && !asset.documentAvailable && !asset.hasStoredFile);
  if (missingPolicy) gaps.push('Insurance is recorded without a policy document.');
  return gaps;
}

function isDependent(member: ScoreMember, now: Date): boolean {
  if (member.relationship === 'CHILD') return true;
  if (!member.dateOfBirth) return false;
  const years = now.getUTCFullYear() - member.dateOfBirth.getUTCFullYear();
  const birthday = new Date(Date.UTC(now.getUTCFullYear(), member.dateOfBirth.getUTCMonth(), member.dateOfBirth.getUTCDate()));
  const age = birthday.getTime() > now.getTime() ? years - 1 : years;
  return age < 18;
}

function dimension(key: DimensionResult['key'], label: string, score: number | null, status: DimensionStatus, note: string): DimensionResult {
  return { key, label, score, status, note };
}

function ratio(part: number, total: number): number {
  if (total <= 0) return 0;
  return round((part / total) * 100);
}

function round(value: number): number {
  return Math.round(Math.max(0, Math.min(100, value)) * 100) / 100;
}

export function scoresAreComparable(leftVersion: number, rightVersion: number): boolean {
  return leftVersion === rightVersion;
}

export function historyVersion(value: number | null | undefined): number {
  return value == null || value < 1 ? 1 : value;
}
