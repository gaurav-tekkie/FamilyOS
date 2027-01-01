import 'dotenv/config';
import { withRequiredDatabaseTls } from './database-url.js';
import { assertJwtLifetimes, assertJwtSecret } from './jwt-secret.js';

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

const jwtAccessTtlSeconds = seconds('JWT_ACCESS_TTL_SECONDS', 15 * 60);
const jwtRefreshTtlSeconds = seconds('JWT_REFRESH_TTL_SECONDS', 30 * 24 * 60 * 60);
assertJwtLifetimes(jwtAccessTtlSeconds, jwtRefreshTtlSeconds);

const production = process.env.NODE_ENV === 'production';
const databaseUrl = withRequiredDatabaseTls(required('DATABASE_URL'), production);
if (databaseUrl !== process.env.DATABASE_URL) process.env.DATABASE_URL = databaseUrl;

export const env = {
  port: Number(process.env.PORT ?? 3000),
  databaseUrl,
  jwtSecret: assertJwtSecret(required('JWT_SECRET')),
  jwtAccessTtlSeconds,
  jwtRefreshTtlSeconds,
  registerOtpEnabled: process.env.REGISTER_OTP_ENABLED === 'true',
  production,
};
