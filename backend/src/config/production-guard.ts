export type ProductionGuardInput = {
  production: boolean;
  databaseUrl: string;
  databaseName: string;
  familyosTestDb?: string;
  legacySimulation?: string;
  legacyReleaseAutomation?: string;
  storageProvider?: string;
  storageBucket?: string;
  storageRegion?: string;
  storageAccessKeyId?: string;
  storageSecretAccessKey?: string;
  storageSse?: string;
  storageEndpoint?: string;
  publicApiUrl?: string;
  corsOrigin?: string;
  trustProxy?: string;
};

export function productionGuardError(input: ProductionGuardInput): string | null {
  if (!input.production) return null;
  if (input.databaseName === 'familyos' || input.databaseName === 'familyos_test') {
    return 'production must not use the development or test database';
  }
  if (input.familyosTestDb === '1' || input.familyosTestDb === 'true') {
    return 'production must not enable the test database flag';
  }
  if (input.legacySimulation === 'true') {
    return 'production must not enable Legacy simulation';
  }
  if (input.legacyReleaseAutomation === 'true') {
    return 'automatic Legacy release must stay disabled in production';
  }
  if (!databaseUsesTls(input.databaseUrl)) {
    return 'production database connections must use TLS';
  }
  if (input.storageProvider !== 's3') {
    return 'production must use private object storage';
  }
  if (!input.storageBucket || !input.storageRegion || !input.storageAccessKeyId || !input.storageSecretAccessKey) {
    return 'production object storage credentials are missing';
  }
  if (input.storageSse !== 'AES256' && input.storageSse !== 'aws:kms') {
    return 'production object storage encryption is missing';
  }
  if (input.storageEndpoint && !input.storageEndpoint.startsWith('https://')) {
    return 'production object storage must use HTTPS';
  }
  if (!input.publicApiUrl?.startsWith('https://')) {
    return 'production API URL must use HTTPS';
  }
  if (!input.corsOrigin || input.corsOrigin.split(',').some((origin) => origin.trim() && !origin.trim().startsWith('https://'))) {
    return 'production CORS origins must use HTTPS';
  }
  if (input.trustProxy !== 'true') {
    return 'production must trust the HTTPS reverse proxy';
  }
  return null;
}

export function databaseUsesTls(databaseUrl: string): boolean {
  try {
    const url = new URL(databaseUrl);
    const mode = url.searchParams.get('sslmode');
    return mode === 'require' || mode === 'verify-ca' || mode === 'verify-full';
  } catch {
    return false;
  }
}
