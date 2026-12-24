function required(value: string | undefined, name: string): string {
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}

function seconds(raw: string | undefined, name: string, fallback: number): number {
  if (!raw) {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number of seconds`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 3000),
  jwtSecret: required(process.env.JWT_SECRET, 'JWT_SECRET'),
  jwtAccessTtlSeconds: seconds(process.env.JWT_ACCESS_TTL_SECONDS, 'JWT_ACCESS_TTL_SECONDS', 15 * 60),
  jwtRefreshTtlSeconds: seconds(process.env.JWT_REFRESH_TTL_SECONDS, 'JWT_REFRESH_TTL_SECONDS', 30 * 24 * 60 * 60),
};
