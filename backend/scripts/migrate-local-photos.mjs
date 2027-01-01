import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

const apply = process.argv.includes('--apply');
const prisma = new PrismaClient();
const root = resolve(process.env.STORAGE_LOCAL_ROOT ?? 'data/uploads');

const users = await prisma.user.findMany({
  where: { photoUrl: { startsWith: 'local:' } },
  select: { id: true, photoUrl: true },
});
const members = await prisma.familyMember.findMany({
  where: { photoUrl: { startsWith: 'local:' } },
  select: { id: true, photoUrl: true },
});

console.log(`Local user photos: ${users.length}`);
console.log(`Local member photos: ${members.length}`);
if (!apply) {
  console.log('Dry run only. Existing local photos were not changed.');
  await prisma.$disconnect();
  process.exit(0);
}

if (process.env.CONFIRM_PHOTO_MIGRATION !== 'yes') {
  console.error('Set CONFIRM_PHOTO_MIGRATION=yes before rewriting photo URLs');
  process.exit(1);
}
if (process.env.STORAGE_PROVIDER !== 's3') {
  console.error('Set STORAGE_PROVIDER=s3 before applying the migration');
  process.exit(1);
}
const databaseName = new URL(process.env.DATABASE_URL ?? 'postgresql://localhost/unknown').pathname.replace(/^\//, '');
if (databaseName === 'familyos_test' || databaseName === 'familyos') {
  console.error('Refusing to migrate development or test photo data');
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

async function copy(kind, ownerId, storageUrl) {
  const relative = storageUrl.slice('local:'.length).replace(/\\/g, '/');
  const bytes = readFileSync(resolve(root, relative));
  const digest = createHash('sha256').update(bytes).digest('hex');
  const extension = relative.split('.').pop() || 'jpg';
  const key = kind === 'user'
    ? `profile-photos/${ownerId}/${ownerId}.${extension}`
    : `profile-photos/members/${ownerId}/${ownerId}.${extension}`;
  await client.send(new PutObjectCommand({
    Bucket: process.env.STORAGE_BUCKET,
    Key: key,
    Body: bytes,
    ContentType: 'application/octet-stream',
    ServerSideEncryption: process.env.STORAGE_SSE === 'aws:kms' ? 'aws:kms' : 'AES256',
  }));
  const stored = await client.send(new GetObjectCommand({ Bucket: process.env.STORAGE_BUCKET, Key: key }));
  const remote = Buffer.from(await stored.Body.transformToByteArray());
  if (createHash('sha256').update(remote).digest('hex') !== digest) {
    throw new Error('Copied photo failed its integrity check');
  }
  return `object:${key}`;
}

let copied = 0;
let failed = 0;
for (const user of users) {
  try {
    const next = await copy('user', user.id, user.photoUrl);
    await prisma.user.update({ where: { id: user.id }, data: { photoUrl: next } });
    copied += 1;
  } catch {
    failed += 1;
  }
}
for (const member of members) {
  try {
    const next = await copy('member', member.id, member.photoUrl);
    await prisma.familyMember.update({ where: { id: member.id }, data: { photoUrl: next } });
    copied += 1;
  } catch {
    failed += 1;
  }
}

console.log(`Copied ${copied}. Failed ${failed}. Local files were kept.`);
await prisma.$disconnect();
if (failed > 0) process.exit(1);
