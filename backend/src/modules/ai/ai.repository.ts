import type { PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { rankCitations } from './ai.search.js';
import type { AskCitation } from './ai.types.js';
import { loadFamilySnapshot, type FamilySnapshot } from './family-snapshot.js';

export class AiRepository {
  constructor(private readonly db: PrismaClient) {}

  snapshot(familyId: string): Promise<FamilySnapshot> {
    return loadFamilySnapshot(this.db, familyId);
  }

  async search(familyId: string, query: string, topic: string | null): Promise<AskCitation[]> {
    return rankCitations(await this.snapshot(familyId), query, topic);
  }
}

export const aiRepository = new AiRepository(prisma);
