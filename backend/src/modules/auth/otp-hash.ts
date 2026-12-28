import { createHash, randomInt, timingSafeEqual } from 'node:crypto';

export function createOtpCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

export function hashOtp(code: string): string {
  return createHash('sha256').update(code).digest('hex');
}

export function otpMatches(code: string, codeHash: string): boolean {
  const actual = Buffer.from(hashOtp(code), 'hex');
  const expected = Buffer.from(codeHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
