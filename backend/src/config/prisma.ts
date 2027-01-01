import 'dotenv/config';
import { PrismaClient } from '@prisma/client';

function pooledDatabaseUrl(url: string | undefined): string | undefined {
  if (!url || process.env.NODE_ENV !== 'production') return url;
  const parsed = new URL(url);
  if (!parsed.searchParams.has('connection_limit')) {
    parsed.searchParams.set('connection_limit', process.env.DATABASE_CONNECTION_LIMIT?.trim() || '5');
  }
  return parsed.toString();
}

const pooled = pooledDatabaseUrl(process.env.DATABASE_URL);
if (pooled) process.env.DATABASE_URL = pooled;

export const prisma = new PrismaClient();
