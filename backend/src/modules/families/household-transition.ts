import { AppError } from '../../utils/app-error.js';

export type HouseholdTransitionStage = 'sharing' | 'records' | 'freeze' | 'membership';

export const householdTransitionFailpoint: { stage: HouseholdTransitionStage | null } = { stage: null };

export function failHouseholdTransitionIfRequested(stage: HouseholdTransitionStage): void {
  if (process.env.FAMILYOS_TEST_DB !== '1') return;
  if (householdTransitionFailpoint.stage !== stage) return;
  householdTransitionFailpoint.stage = null;
  throw new AppError(500, 'Internal Server Error', 'Household transition failed');
}
