import { createAsset, listAssets, updateAsset } from '@/lib/assets/api';

export const EMERGENCY_PROFILE_NAME = 'Family emergency profile';

export type EmergencyProfileInput = {
  bloodGroup: string;
  allergies: string;
  medications: string;
  conditions: string;
  homeAddress: string;
  ambulancePhone: string;
};

export function profileNotes(input: EmergencyProfileInput): string {
  return [
    `Blood group: ${input.bloodGroup.trim()}`,
    `Allergies: ${input.allergies.trim()}`,
    `Medications: ${input.medications.trim()}`,
    `Conditions: ${input.conditions.trim()}`,
    `Home address: ${input.homeAddress.trim()}`,
    `Ambulance: ${input.ambulancePhone.trim()}`,
  ].join('\n');
}

export async function saveEmergencyProfile(input: EmergencyProfileInput): Promise<void> {
  const notes = profileNotes(input);
  const assets = await listAssets('EMERGENCY_INFO');
  const existing = assets.find((asset) => asset.assetName === EMERGENCY_PROFILE_NAME);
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
