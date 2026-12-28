import { MOBILE_MESSAGE, nationalMobile } from '@/lib/phone/national';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function splitIdentifier(value: string): { email?: string; mobile?: string } {
  const trimmed = value.trim();
  if (trimmed.includes('@')) {
    return { email: trimmed };
  }
  return { mobile: nationalMobile(trimmed) ?? trimmed };
}

export function identifierIssue(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes('@')) return null;
  return nationalMobile(trimmed) ? null : MOBILE_MESSAGE;
}

export function registrationIssue(input: {
  fullName: string;
  mobile: string;
  email: string;
  password: string;
  confirmPassword: string;
}): string | null {
  if (!input.fullName.trim()) return 'Enter your full name.';
  if (!input.mobile.trim()) return 'Enter your mobile number.';
  if (!nationalMobile(input.mobile)) return MOBILE_MESSAGE;
  if (!input.email.trim()) return 'Enter your email address.';
  if (!EMAIL_PATTERN.test(input.email.trim())) return 'Enter a valid email address.';
  if (input.password.length < 8) return 'Password must be at least 8 characters.';
  if (input.password !== input.confirmPassword) return 'Passwords do not match.';
  return null;
}
