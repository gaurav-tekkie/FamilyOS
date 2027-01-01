import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { AppError } from '../../utils/app-error.js';

export type ObjectStore = {
  put(key: string, bytes: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<Buffer>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
};

export function storageProvider(): 'local' | 's3' {
  return process.env.STORAGE_PROVIDER === 's3' ? 's3' : 'local';
}

export function objectStorageConfigured(): boolean {
  return Boolean(
    process.env.STORAGE_BUCKET?.trim()
    && process.env.STORAGE_REGION?.trim()
    && process.env.STORAGE_ACCESS_KEY_ID?.trim()
    && process.env.STORAGE_SECRET_ACCESS_KEY?.trim()
    && process.env.STORAGE_SSE?.trim(),
  );
}

function storageUnavailable(): AppError {
  return new AppError(503, 'Service Unavailable', 'Document storage is unavailable');
}

function isMissingObject(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const named = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return named.name === 'NotFound' || named.name === 'NoSuchKey' || named.$metadata?.httpStatusCode === 404;
}

export function createS3ObjectStore(): ObjectStore {
  if (!objectStorageConfigured()) {
    throw new AppError(503, 'Service Unavailable', 'Document storage is not configured');
  }
  if (process.env.NODE_ENV === 'production' && process.env.STORAGE_SSE !== 'AES256' && process.env.STORAGE_SSE !== 'aws:kms') {
    throw new AppError(503, 'Service Unavailable', 'Document storage encryption is not configured');
  }
  const endpoint = process.env.STORAGE_ENDPOINT?.trim();
  if (process.env.NODE_ENV === 'production' && endpoint && !endpoint.startsWith('https://')) {
    throw new AppError(503, 'Service Unavailable', 'Document storage must use HTTPS');
  }
  const client = new S3Client({
    region: process.env.STORAGE_REGION,
    endpoint: endpoint || undefined,
    forcePathStyle: process.env.STORAGE_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: process.env.STORAGE_ACCESS_KEY_ID ?? '',
      secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY ?? '',
    },
  });
  const bucket = process.env.STORAGE_BUCKET ?? '';
  const sse = process.env.STORAGE_SSE === 'aws:kms' ? 'aws:kms' : 'AES256';
  const kmsKey = process.env.STORAGE_KMS_KEY_ID?.trim();

  return {
    async put(key, bytes, contentType) {
      try {
        await client.send(new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          Body: bytes,
          ContentType: contentType,
          ServerSideEncryption: sse,
          SSEKMSKeyId: sse === 'aws:kms' ? kmsKey : undefined,
        }));
      } catch {
        throw storageUnavailable();
      }
    },
    async get(key) {
      try {
        const result = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
        if (!result.Body) throw new AppError(404, 'Not Found', 'Document file has not been uploaded');
        return Buffer.from(await result.Body.transformToByteArray());
      } catch (error) {
        if (error instanceof AppError) throw error;
        if (isMissingObject(error)) throw new AppError(404, 'Not Found', 'Document file has not been uploaded');
        throw storageUnavailable();
      }
    },
    async exists(key) {
      try {
        await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
        return true;
      } catch (error) {
        if (isMissingObject(error)) return false;
        throw storageUnavailable();
      }
    },
    async delete(key) {
      try {
        await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      } catch (error) {
        if (isMissingObject(error)) return;
        throw storageUnavailable();
      }
    },
  };
}

let overrideStore: ObjectStore | null = null;

export function setObjectStoreForTests(store: ObjectStore | null): void {
  overrideStore = store;
}

export function objectStore(): ObjectStore {
  if (overrideStore) return overrideStore;
  return createS3ObjectStore();
}
