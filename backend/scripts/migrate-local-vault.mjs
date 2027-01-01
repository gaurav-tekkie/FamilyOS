import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const apply = process.argv.includes('--apply');
const prisma = new PrismaClient();
const root = resolve(process.env.STORAGE_LOCAL_ROOT ?? 'data/uploads');

function objectKey(storageUrl, document) {
  if (!storageUrl.startsWith('local:')) return null;
  return storageUrl.slice('local:'.length).replace(/\\/g, '/');
}

const documents = await prisma.document.findMany({
  where: { storageUrl: { startsWith: 'local:' } },
  select: { id: true, familyId: true, storageUrl: true, mimeType: true },
});

console.log(`${documents.length} local vault files can be copied. Existing files will be kept.`);
if (!apply) {
  console.log('Dry run only. Re-run with --apply after object storage is configured.');
  await prisma.$disconnect();
  process.exit(0);
}

if (process.env.CONFIRM_VAULT_MIGRATION !== 'yes') {
  console.error('Set CONFIRM_VAULT_MIGRATION=yes before rewriting storage URLs');
  process.exit(1);
}
if (process.env.STORAGE_PROVIDER !== 's3') {
  console.error('Set STORAGE_PROVIDER=s3 before applying the migration');
  process.exit(1);
}
const databaseName = new URL(process.env.DATABASE_URL ?? 'postgresql://localhost/unknown').pathname.replace(/^\//, '');
if (databaseName === 'familyos_test') {
  console.error('Refusing to migrate the test database');
  process.exit(1);
}

const client = new S3Client({
  region: process.env.STORAGE_REGION,
  endpoint: process.env.STORAGE_ENDPOINT || undefined,
  forcePathStyle: process.env.STORAGE_FORCE_PATH_STYLE === 'true',
  credentials: {
    accessKeyId: process.env.STORAGE_ACCESS_KEY_ID ?? '',
    secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY ?? '',
  },
});

let copied = 0;
for (const document of documents) {
  const key = objectKey(document.storageUrl, document);
  if (!key) continue;
  const filePath = resolve(root, key);
  const bytes = readFileSync(filePath);
  const digest = createHash('sha256').update(bytes).digest('hex');
  await client.send(new PutObjectCommand({
    Bucket: process.env.STORAGE_BUCKET,
    Key: key,
    Body: bytes,
    ContentType: document.mimeType ?? 'application/octet-stream',
    ServerSideEncryption: process.env.STORAGE_SSE === 'aws:kms' ? 'aws:kms' : 'AES256',
  }));
  const stored = await client.send(new GetObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: key }));
  const remote = Buffer.from(await stored.Body.transformToByteArray());
  if (createHash('sha256').update(remote).digest('hex') !== digest) {
    console.error('Copied object failed its integrity check');
    process.exit(1);
  }
  await prisma.document.update({ where: { id: document.id }, data: { storageUrl: `object:${key}` } });
  copied += 1;
}

console.log(`Copied ${copied} files. Local files were not deleted.`);
await prisma.$disconnect();
