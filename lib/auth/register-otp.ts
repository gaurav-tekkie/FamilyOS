// First-time registration OTP is implemented and commented out until a messaging plan is purchased.
// To turn it on:
// 1. Uncomment the OTP block in app/(auth)/register.tsx
// 2. Set REGISTER_OTP_ENABLED=true on the API
// 3. Uncomment the SMS/email provider calls in backend/src/modules/auth/register-otp.delivery.ts

export const REGISTER_OTP_ENABLED = false;

export function registerOtpIssue(code: string): string | null {
  return /^\d{6}$/.test(code.trim()) ? null : 'Enter the 6-digit code';
}
