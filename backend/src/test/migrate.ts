import { execSync } from 'node:child_process';

/** Apply version-controlled Prisma migrations to familyos_test only. */
export function applyTestMigrations(): void {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl?.endsWith('/familyos_test')) {
    throw new Error('Refusing to migrate a non-test database');
  }
  execSync('npx prisma migrate deploy', { stdio: 'inherit', env: process.env });
}
