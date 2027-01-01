import { app } from './app.js';
import { env } from './config/env.js';
import { productionGuardError } from './config/production-guard.js';
import { prisma } from './config/prisma.js';
import { startArchivePurgeMonitor } from './modules/archive/archive-purge.monitor.js';
import { startLegacyReleaseMonitor } from './modules/legacy/legacy-release.monitor.js';

async function connectedDatabaseName(): Promise<string> {
  const rows = await prisma.$queryRaw<Array<{ current_database: string }>>`SELECT current_database()`;
  return rows[0]?.current_database ?? '';
}

async function start(): Promise<void> {
  const databaseName = await connectedDatabaseName();
  const testApi = env.port === 3001 || process.env.FAMILYOS_TEST_DB === '1' || process.env.LEGACY_SIMULATION === 'true';
  if (testApi && databaseName !== 'familyos_test') {
    throw new Error(`Refusing to start: connected database is ${databaseName || 'unknown'}, expected familyos_test`);
  }
  if (env.production && (databaseName === 'familyos' || databaseName === 'familyos_test')) {
    throw new Error('Refusing to start: production must not use the development or test database');
  }
  if (!env.production && env.port === 3000 && databaseName !== 'familyos') {
    throw new Error(`Refusing to start: port 3000 must use familyos, connected database is ${databaseName || 'unknown'}`);
  }
  if (env.port === 3001 && process.env.LEGACY_RELEASE_AUTOMATION === 'true') {
    throw new Error('Refusing to start: automatic Legacy release must stay disabled on the test API');
  }
  if (env.production && process.env.LEGACY_RELEASE_AUTOMATION === 'true') {
    throw new Error('Refusing to start: automatic Legacy release must stay disabled in production');
  }
  const productionError = productionGuardError({
    production: env.production,
    databaseUrl: env.databaseUrl,
    databaseName,
    familyosTestDb: process.env.FAMILYOS_TEST_DB,
    legacySimulation: process.env.LEGACY_SIMULATION,
    legacyReleaseAutomation: process.env.LEGACY_RELEASE_AUTOMATION,
    storageProvider: process.env.STORAGE_PROVIDER,
    storageBucket: process.env.STORAGE_BUCKET,
    storageRegion: process.env.STORAGE_REGION,
    storageAccessKeyId: process.env.STORAGE_ACCESS_KEY_ID,
    storageSecretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY,
    storageSse: process.env.STORAGE_SSE,
    storageEndpoint: process.env.STORAGE_ENDPOINT,
    publicApiUrl: process.env.PUBLIC_API_URL,
    corsOrigin: process.env.CORS_ORIGIN,
    trustProxy: process.env.TRUST_PROXY,
  });
  if (productionError) {
    throw new Error(`Refusing to start: ${productionError}`);
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(`FamilyOS API listening on 0.0.0.0:${env.port}`);
    console.log(`Connected database: ${databaseName}`);
    startLegacyReleaseMonitor();
    startArchivePurgeMonitor();
  });
}

void start().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'API failed to start';
  console.error(message);
  process.exit(1);
});
