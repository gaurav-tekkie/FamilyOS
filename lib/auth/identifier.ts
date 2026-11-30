export function splitIdentifier(value: string): { email?: string; mobile?: string } {
  const trimmed = value.trim();
  if (trimmed.includes('@')) {
    return { email: trimmed };
  }
  return { mobile: trimmed };
}
