import { createAsset, listAssets, updateAsset } from '@/lib/assets/api';

export const EMERGENCY_PROFILE_NAME = 'Family emergency profile';
export const MEDICAL_PROFILE_NAME = 'Medical profile';

export type EmergencyProfileInput = {
  bloodGroup: string;
  allergies: string;
  medications: string;
  conditions: string;
  medicalNotes: string;
  homeAddress: string;
  ambulancePhone: string;
};

export type MedicalProfileInput = {
  bloodGroup: string;
  allergies: string;
  medications: string;
  conditions: string;
  medicalNotes: string;
  school: string;
  instructions: string;
};

export function profileNotes(input: EmergencyProfileInput): string {
  return [
    `Blood group: ${input.bloodGroup.trim()}`,
    `Allergies: ${input.allergies.trim()}`,
    `Medications: ${input.medications.trim()}`,
    `Conditions: ${input.conditions.trim()}`,
    `Medical notes: ${input.medicalNotes.trim()}`,
    `Home address: ${input.homeAddress.trim()}`,
    `Ambulance: ${input.ambulancePhone.trim()}`,
  ].join('\n');
}

export function medicalNotes(input: MedicalProfileInput): string {
  return [
    `Blood group: ${input.bloodGroup.trim()}`,
    `Allergies: ${input.allergies.trim()}`,
    `Medications: ${input.medications.trim()}`,
    `Conditions: ${input.conditions.trim()}`,
    `Medical notes: ${input.medicalNotes.trim()}`,
    `School: ${input.school.trim()}`,
    `Emergency instructions: ${input.instructions.trim()}`,
  ].join('\n');
}

export async function saveEmergencyProfile(input: EmergencyProfileInput): Promise<void> {
  await saveHouseholdEmergency({ homeAddress: input.homeAddress, ambulancePhone: input.ambulancePhone });
}

export async function saveHouseholdEmergency(input: { homeAddress: string; ambulancePhone: string }): Promise<void> {
  const assets = await listAssets('EMERGENCY_INFO');
  const existing = assets.find((asset) => asset.assetName === EMERGENCY_PROFILE_NAME);
  const notes = mergeHouseholdNotes(existing?.notes, input);
  if (existing) {
    await updateAsset(existing.id, { notes, assetName: EMERGENCY_PROFILE_NAME });
    return;
  }
  await createAsset({
    assetType: 'EMERGENCY_INFO',
    assetName: EMERGENCY_PROFILE_NAME,
    notes,
    familyAccessible: true,
  });
}

export async function saveMedicalProfile(ownerMemberId: string, input: MedicalProfileInput): Promise<void> {
  const notes = medicalNotes(input);
  const assets = await listAssets('EMERGENCY_INFO');
  const existing = assets.find((asset) => asset.assetName === MEDICAL_PROFILE_NAME && asset.ownerMemberId === ownerMemberId);
  if (existing) {
    await updateAsset(existing.id, { notes, assetName: MEDICAL_PROFILE_NAME, ownerMemberId });
    return;
  }
  await createAsset({
    assetType: 'EMERGENCY_INFO',
    assetName: MEDICAL_PROFILE_NAME,
    notes,
    ownerMemberId,
    familyAccessible: false,
    visibility: 'PRIVATE',
  });
}

function mergeHouseholdNotes(existing: string | null | undefined, input: { homeAddress: string; ambulancePhone: string }): string {
  const kept = (existing ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^(?:home\s+address|address|ambulance(?:\s*(?:number|phone))?)\s*[:\-]/i.test(line));
  return [
    ...kept,
    `Home address: ${input.homeAddress.trim()}`,
    `Ambulance: ${input.ambulancePhone.trim()}`,
  ].join('\n');
}
