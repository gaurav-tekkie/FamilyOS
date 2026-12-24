const WEAK_SECRETS = new Set([
  'secret',
  'changeme',
  'password',
  'jwtsecret',
  'jwt_secret',
  'familyos',
  'familyos-secret',
]);

export function assertJwtSecret(secret: string): string {
  const value = secret.trim();
  if (value.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters');
  }
  if (WEAK_SECRETS.has(value.toLowerCase())) {
    throw new Error('JWT_SECRET is too weak');
  }
  return value;
}

export function assertJwtLifetimes(accessTtlSeconds: number, refreshTtlSeconds: number): void {
  if (accessTtlSeconds > 60 * 60) {
    throw new Error('JWT_ACCESS_TTL_SECONDS must be 3600 or less');
  }
  if (refreshTtlSeconds > 90 * 24 * 60 * 60) {
    throw new Error('JWT_REFRESH_TTL_SECONDS must be 90 days or less');
  }
  if (accessTtlSeconds >= refreshTtlSeconds) {
    throw new Error('JWT_ACCESS_TTL_SECONDS must be shorter than JWT_REFRESH_TTL_SECONDS');
  }
}
