/** Family OS phone rules are India-specific: 10-digit mobiles and a 91 country code. */
export const EMERGENCY_REGION = 'IN';

export const NATIONAL_EMERGENCY_NUMBER = '112';
export const AMBULANCE_NUMBER = '108';

export function nationalEmergencyNumber(): string | null {
  return EMERGENCY_REGION === 'IN' ? NATIONAL_EMERGENCY_NUMBER : null;
}

export function ambulanceServiceNumber(): string | null {
  return EMERGENCY_REGION === 'IN' ? AMBULANCE_NUMBER : null;
}
