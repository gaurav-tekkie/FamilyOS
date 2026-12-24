import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { historyVersion, scoreReadiness, scoresAreComparable, type ScoreInputData } from './scoring.js';

const now = new Date('2026-12-23T00:00:00.000Z');

function base(overrides: Partial<ScoreInputData> = {}): ScoreInputData {
  return {
    assets: [],
    documents: [],
    members: [],
    memberships: [],
    plans: [],
    emergencyContactCount: 0,
    now,
    ...overrides,
  };
}

function asset(partial: Partial<ScoreInputData['assets'][number]> & Pick<ScoreInputData['assets'][number], 'id' | 'assetType'>): ScoreInputData['assets'][number] {
  return {
    createdByUserId: 'owner',
    institutionName: null,
    notes: null,
    documentAvailable: false,
    familyAccessible: false,
    visibility: 'PRIVATE',
    lastReviewedAt: null,
    nomineeCount: 0,
    hasStoredFile: false,
    legacyPrepared: false,
    ...partial,
  };
}

describe('readiness scoring', () => {
  it('does not score an empty household as complete', () => {
    const result = scoreReadiness(base());
    assert.equal(result.assessmentComplete, false);
    assert.equal(result.overallScore, null);
    assert.equal(result.dimensions.every((item) => item.score == null || (item.score >= 0 && item.score <= 100)), true);
  });

  it('treats a household with no vault records as insufficient access, not 100', () => {
    const result = scoreReadiness(base({
      memberships: [{ userId: 'owner', role: 'OWNER' }],
      members: [{ id: 'm1', userId: 'owner', relationship: 'SELF', dateOfBirth: null, accessLevel: 4, isExecutor: false, isGuardian: false, isEmergencyContact: false, emergencyOptOut: false }],
    }));
    assert.equal(result.visibilityScore, null);
    assert.equal(result.dimensions.find((item) => item.key === 'visibilityScore')?.status, 'insufficient');
    assert.equal(result.overallScore, null);
  });

  it('does not treat an unreviewed private record as intentional privacy', () => {
    const result = scoreReadiness(base({
      assets: [asset({ id: 'a1', assetType: 'BANK_ACCOUNT', institutionName: 'Bank' })],
    }));
    assert.equal(result.visibilityScore, null);
    assert.equal(result.dimensions.find((item) => item.key === 'visibilityScore')?.status, 'insufficient');
  });

  it('counts a reviewed private record without lowering readiness', () => {
    const result = scoreReadiness(base({
      assets: [asset({ id: 'a1', assetType: 'BANK_ACCOUNT', institutionName: 'Bank', lastReviewedAt: now })],
    }));
    assert.equal(result.visibilityScore, 100);
    assert.equal(result.dimensions.find((item) => item.key === 'visibilityScore')?.status, 'assessed');
  });

  it('does not treat an older Legacy visibility label as a reviewed access choice', () => {
    const result = scoreReadiness(base({
      assets: [asset({ id: 'a1', assetType: 'BANK_ACCOUNT', institutionName: 'Bank', visibility: 'LEGACY' })],
    }));
    assert.equal(result.visibilityScore, null);
    assert.equal(result.dimensions.find((item) => item.key === 'visibilityScore')?.status, 'insufficient');
  });

  it('counts a shared record as an access decision', () => {
    const result = scoreReadiness(base({
      assets: [asset({ id: 'a1', assetType: 'BANK_ACCOUNT', institutionName: 'Bank', familyAccessible: true, visibility: 'HOUSEHOLD' })],
    }));
    assert.equal(result.visibilityScore, 100);
  });

  it('excludes records that do not need a supporting document', () => {
    const result = scoreReadiness(base({
      assets: [asset({ id: 'a1', assetType: 'BANK_ACCOUNT', institutionName: 'Bank', lastReviewedAt: now })],
    }));
    assert.equal(result.documentationScore, null);
    assert.equal(result.dimensions.find((item) => item.key === 'documentationScore')?.status, 'not_applicable');
  });

  it('requires a policy document for insurance', () => {
    const result = scoreReadiness(base({
      assets: [asset({ id: 'a1', assetType: 'INSURANCE', institutionName: 'Insurer', nomineeCount: 1, lastReviewedAt: now })],
    }));
    assert.equal(result.documentationScore, 0);
  });

  it('does not require an expiry date on a bank account', () => {
    const result = scoreReadiness(base({
      assets: [asset({ id: 'a1', assetType: 'BANK_ACCOUNT', institutionName: 'Bank', lastReviewedAt: now })],
    }));
    assert.equal(result.financialHygieneScore, 100);
  });

  it('does not require an expiry date on a vehicle invoice', () => {
    const result = scoreReadiness(base({
      documents: [{
        id: 'd1',
        createdByUserId: 'owner',
        assetId: null,
        documentType: 'VEHICLE',
        hasStoredFile: true,
        expiryDate: null,
        visibility: 'PRIVATE',
        shared: false,
        lastReviewedAt: now,
        legacyPrepared: false,
      }],
    }));
    assert.equal(result.financialHygieneScore, 100);
  });

  it('names the missing financial detail without requiring a value', () => {
    const result = scoreReadiness(base({
      assets: [asset({ id: 'a1', assetType: 'BANK_ACCOUNT', lastReviewedAt: now })],
    }));
    assert.equal(result.financialHygieneScore, 0);
    assert.equal(result.criticalGaps.some((gap) => gap.includes('institution name')), true);
  });

  it('does not require an estimated value', () => {
    const result = scoreReadiness(base({
      assets: [asset({ id: 'a1', assetType: 'LOAN', institutionName: 'Lender', lastReviewedAt: now })],
    }));
    assert.equal(result.financialHygieneScore, 100);
  });

  it('does not penalize a child for restricted access', () => {
    const result = scoreReadiness(base({
      memberships: [{ userId: 'owner', role: 'OWNER' }, { userId: 'admin', role: 'ADMIN' }],
      members: [
        { id: 'm1', userId: 'owner', relationship: 'SELF', dateOfBirth: null, accessLevel: 4, isExecutor: false, isGuardian: false, isEmergencyContact: true, emergencyOptOut: false },
        { id: 'm2', userId: null, relationship: 'CHILD', dateOfBirth: new Date('2016-01-01'), accessLevel: 0, isExecutor: false, isGuardian: false, isEmergencyContact: false, emergencyOptOut: false },
      ],
      emergencyContactCount: 1,
    }));
    assert.equal(result.familyAccessScore, 100);
  });

  it('does not award full family access when there is no backup administrator', () => {
    const result = scoreReadiness(base({
      memberships: [{ userId: 'owner', role: 'OWNER' }],
      members: [{ id: 'm1', userId: 'owner', relationship: 'SELF', dateOfBirth: null, accessLevel: 4, isExecutor: false, isGuardian: false, isEmergencyContact: true, emergencyOptOut: false }],
      emergencyContactCount: 1,
    }));
    assert.equal((result.familyAccessScore ?? 100) < 100, true);
    assert.equal(result.criticalGaps.some((gap) => gap.includes('No backup administrator is designated.') && gap.includes('Full Access / Co-Admin')), true);
  });

  it('does not treat a saved but unconfirmed Legacy plan as confirmed', () => {
    const result = scoreReadiness(base({
      memberships: [{ userId: 'owner', role: 'OWNER' }],
      members: [
        { id: 'm1', userId: 'owner', relationship: 'SELF', dateOfBirth: null, accessLevel: 4, isExecutor: false, isGuardian: false, isEmergencyContact: false, emergencyOptOut: false },
        { id: 'm2', userId: 'helper', relationship: 'SPOUSE', dateOfBirth: null, accessLevel: 2, isExecutor: true, isGuardian: false, isEmergencyContact: false, emergencyOptOut: false },
      ],
      plans: [{ ownerUserId: 'owner', confirmedAt: null, helperMemberIds: ['m2'], recipientCount: 1, eligibleItemCount: 1, onHold: false }],
    }));
    assert.equal((result.continuityScore ?? 100) < 100, true);
    assert.equal(result.criticalGaps.some((gap) => gap.includes('not confirmed')), true);
  });

  it('does not treat a Legacy rule without recipients as ready', () => {
    const result = scoreReadiness(base({
      memberships: [{ userId: 'owner', role: 'OWNER' }],
      members: [
        { id: 'm1', userId: 'owner', relationship: 'SELF', dateOfBirth: null, accessLevel: 4, isExecutor: false, isGuardian: false, isEmergencyContact: false, emergencyOptOut: false },
        { id: 'm2', userId: 'helper', relationship: 'SPOUSE', dateOfBirth: null, accessLevel: 2, isExecutor: true, isGuardian: false, isEmergencyContact: false, emergencyOptOut: false },
      ],
      plans: [{ ownerUserId: 'owner', confirmedAt: now, helperMemberIds: ['m2'], recipientCount: 0, eligibleItemCount: 1, onHold: false }],
    }));
    assert.equal((result.continuityScore ?? 100) < 100, true);
    assert.equal(result.criticalGaps.some((gap) => gap.includes('no recipients')), true);
  });

  it('scores each personal Legacy plan separately', () => {
    const result = scoreReadiness(base({
      memberships: [{ userId: 'owner', role: 'OWNER' }, { userId: 'spouse', role: 'ADMIN' }],
      members: [
        { id: 'm1', userId: 'owner', relationship: 'SELF', dateOfBirth: null, accessLevel: 4, isExecutor: false, isGuardian: false, isEmergencyContact: false, emergencyOptOut: false },
        { id: 'm2', userId: 'spouse', relationship: 'SPOUSE', dateOfBirth: null, accessLevel: 4, isExecutor: true, isGuardian: false, isEmergencyContact: false, emergencyOptOut: false },
      ],
      plans: [
        { ownerUserId: 'owner', confirmedAt: now, helperMemberIds: ['m2'], recipientCount: 1, eligibleItemCount: 1, onHold: false },
        { ownerUserId: 'spouse', confirmedAt: null, helperMemberIds: [], recipientCount: 0, eligibleItemCount: 1, onHold: false },
      ],
    }));
    assert.equal(result.continuityScore, 50);
  });

  it('leaves missing coverage unknown', () => {
    const result = scoreReadiness(base());
    assert.equal(result.coverage.every((item) => item.state === 'unknown'), true);
  });

  it('keeps historical scores on the previous methodology', () => {
    assert.equal(historyVersion(undefined), 1);
    assert.equal(scoresAreComparable(1, 2), false);
    assert.equal(scoresAreComparable(2, 2), true);
  });

  it('returns the same scores for the same inputs', () => {
    const input = base({
      assets: [asset({ id: 'a1', assetType: 'BANK_ACCOUNT', institutionName: 'Bank', lastReviewedAt: now })],
      memberships: [{ userId: 'owner', role: 'OWNER' }],
    });
    assert.deepEqual(scoreReadiness(input), scoreReadiness(input));
  });

  it('does not include private record names in the score result', () => {
    const result = scoreReadiness(base({
      assets: [asset({ id: 'secret-id', assetType: 'BANK_ACCOUNT', institutionName: 'Private Bank', notes: 'secret note', lastReviewedAt: now })],
    }));
    const text = JSON.stringify(result);
    assert.equal(text.includes('Private Bank'), false);
    assert.equal(text.includes('secret note'), false);
    assert.equal(text.includes('secret-id'), false);
  });
});
