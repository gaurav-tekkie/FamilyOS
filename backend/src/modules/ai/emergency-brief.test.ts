import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildEmergencyBrief } from './emergency-brief.js';
import type { FamilySnapshot } from './family-snapshot.js';

describe('emergency brief', () => {
  it('keeps each person medical profile separate and hides another person private notes', () => {
    const brief = buildEmergencyBrief(snapshot({
      assets: [
        medical('med-self', 'member-self', 'user-self', 'Blood group: O+\nAllergies: Dust'),
        medical('med-other', 'member-other', 'user-other', 'Blood group: A+\nAllergies: Peanuts'),
      ],
    }), 'user-self');
    const self = brief.medicalProfiles.find((profile) => profile.isSelf);
    const other = brief.medicalProfiles.find((profile) => profile.memberId === 'member-other');
    assert.equal(self?.bloodGroup, 'O+');
    assert.equal(self?.allergies, 'Dust');
    assert.equal(other?.bloodGroup, 'A+');
    assert.equal(brief.bloodGroup, 'O+');
  });

  it('does not treat a household emergency profile created by someone else as the viewer medical record', () => {
    const brief = buildEmergencyBrief(snapshot({
      assets: [{
        ...asset('legacy', 'EMERGENCY_INFO', 'Family emergency profile'),
        notes: 'Blood group: B+\nAllergies: Latex\nHome address: 12 Lake Road',
        createdByUserId: 'user-other',
        visibility: 'HOUSEHOLD',
      }],
    }), 'user-self');
    assert.equal(brief.bloodGroup, null);
    assert.equal(brief.homeAddress, '12 Lake Road');
    assert.equal(brief.medicalProfiles.find((profile) => profile.isSelf)?.bloodGroup, null);
  });

  it('reads insurance company, policy number, helpline, expiry, and nominee from the vault record', () => {
    const brief = buildEmergencyBrief(snapshot({
      assets: [{
        ...asset('ins-1', 'INSURANCE', 'Term Insurance'),
        institutionName: 'Example Life',
        policyNumber: 'POL-100',
        helpline: '1800123456',
        renewalDate: new Date('2027-04-01'),
        notes: null,
      }],
      nominees: [{ id: 'nom-1', assetId: 'ins-1', nomineeName: 'Nominee One', nomineeMemberId: null }],
    }), 'user-self');
    assert.equal(brief.policies[0]?.company, 'Example Life');
    assert.equal(brief.policies[0]?.policyNumber, 'POL-100');
    assert.equal(brief.policies[0]?.helpline, '1800123456');
    assert.equal(brief.policies[0]?.expiryDate, '2027-04-01');
    assert.equal(brief.policies[0]?.nominee, 'Nominee One');
    assert.equal(brief.policies[0]?.insuranceType, 'Term insurance');
  });

  it('shows a missing policy number without inventing one', () => {
    const brief = buildEmergencyBrief(snapshot({
      assets: [{
        ...asset('ins-2', 'INSURANCE', 'Home Loan Insurance'),
        institutionName: 'Example Cover',
        policyNumber: null,
        helpline: null,
        notes: null,
      }],
    }), 'user-self');
    assert.equal(brief.policies[0]?.company, 'Example Cover');
    assert.equal(brief.policies[0]?.policyNumber, null);
    assert.equal(brief.policies[0]?.helpline, null);
    assert.equal(brief.policies[0]?.insuranceType, 'Home loan insurance');
  });

  it('lists doctor and hospital contacts by saved type', () => {
    const brief = buildEmergencyBrief(snapshot({
      contacts: [
        contact('doc-1', 'Clinic Desk', 'DOCTOR', '0401234567'),
        contact('hosp-1', 'City Care', 'HOSPITAL', '0407654321', 'Main Road'),
      ],
    }), 'user-self');
    assert.equal(brief.doctors[0]?.name, 'Clinic Desk');
    assert.equal(brief.hospitals[0]?.name, 'City Care');
    assert.equal(brief.contacts.find((item) => item.id === 'hosp-1')?.address, 'Main Road');
  });

  it('returns no child profiles when the household has no children', () => {
    const brief = buildEmergencyBrief(snapshot({ members: [member('member-self', 'user-self', 'Self One', 'SELF')] }), 'user-self');
    assert.equal(brief.childProfiles.length, 0);
    assert.equal(brief.children.length, 0);
  });

  it('includes guardian details for a saved child', () => {
    const brief = buildEmergencyBrief(snapshot({
      members: [
        member('member-self', 'user-self', 'Self One', 'SELF', { isGuardian: true, mobile: '9000000001' }),
        member('member-child', null, 'Child One', 'CHILD'),
      ],
    }), 'user-self');
    assert.equal(brief.childProfiles[0]?.name, 'Child One');
    assert.equal(brief.childProfiles[0]?.guardians[0]?.name, 'Self One');
  });
});

function snapshot(partial: Partial<FamilySnapshot> = {}): FamilySnapshot {
  return {
    assets: partial.assets ?? [],
    members: partial.members ?? [
      member('member-self', 'user-self', 'Self One', 'SELF'),
      member('member-other', 'user-other', 'Other One', 'SPOUSE'),
    ],
    documents: partial.documents ?? [],
    instructions: partial.instructions ?? [],
    contacts: partial.contacts ?? [],
    archivedMemberIds: [],
    confidential: [],
    legacy: null,
    nominees: partial.nominees ?? [],
  };
}

function asset(id: string, assetType: FamilySnapshot['assets'][number]['assetType'], assetName: string): FamilySnapshot['assets'][number] {
  return {
    id,
    assetType,
    assetName,
    institutionName: null,
    notes: null,
    policyNumber: null,
    helpline: null,
    renewalDate: null,
    familyAccessible: false,
    visibility: 'PRIVATE',
    ownerMemberId: 'member-self',
    createdByUserId: 'user-self',
  };
}

function medical(id: string, ownerMemberId: string, createdByUserId: string, notes: string): FamilySnapshot['assets'][number] {
  return {
    ...asset(id, 'EMERGENCY_INFO', 'Medical profile'),
    ownerMemberId,
    createdByUserId,
    notes,
    visibility: createdByUserId === 'user-self' ? 'PRIVATE' : 'HOUSEHOLD',
  };
}

function member(
  id: string,
  userId: string | null,
  fullName: string,
  relationship: FamilySnapshot['members'][number]['relationship'],
  extra: Partial<FamilySnapshot['members'][number]> = {},
): FamilySnapshot['members'][number] {
  return {
    id,
    userId,
    fullName,
    nickname: null,
    mobile: extra.mobile ?? null,
    email: null,
    relationship,
    dateOfBirth: null,
    isGuardian: extra.isGuardian ?? false,
    isEmergencyContact: false,
    isExecutor: false,
    emergencyOptOut: false,
    isDeleted: false,
  };
}

function contact(
  id: string,
  contactName: string,
  contactType: string,
  phone: string,
  address: string | null = null,
): FamilySnapshot['contacts'][number] {
  return {
    id,
    familyMemberId: null,
    contactName,
    phone,
    email: null,
    contactType,
    address,
    priorityOrder: null,
    isDeleted: false,
  };
}
