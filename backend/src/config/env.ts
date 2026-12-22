import 'dotenv/config';

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}

function seconds(name: string, fallback: number): number {
  const raw = process.env[name];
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
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  jwtAccessTtlSeconds: seconds('JWT_ACCESS_TTL_SECONDS', 15 * 60),
  jwtRefreshTtlSeconds: seconds('JWT_REFRESH_TTL_SECONDS', 30 * 24 * 60 * 60),
  registerOtpEnabled: process.env.REGISTER_OTP_ENABLED === 'true',
};
