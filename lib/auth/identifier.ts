import { MOBILE_MESSAGE, nationalMobile } from '@/lib/phone/national';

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
