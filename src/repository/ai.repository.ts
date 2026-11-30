import type { PrismaClient } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import type { AskCitation } from '../dto/ai.dto.js';

const active = { OR: [{ isDeleted: false }, { isDeleted: null }] };

export class AiRepository {
  constructor(private readonly db: PrismaClient) {}

  async search(familyId: string, query: string): Promise<AskCitation[]> {
    const contains = { contains: query, mode: 'insensitive' as const };
    const [assets, members, documents, instructions, legacy] = await Promise.all([
      this.db.financialAsset.findMany({ where: { familyId, ...active, assetName: contains }, take: 5 }),
      this.db.familyMember.findMany({ where: { familyId, isDeleted: false, fullName: contains }, take: 5 }),
      this.db.document.findMany({ where: { familyId, ...active, fileName: contains }, take: 5 }),
      this.db.familyInstruction.findMany({ where: { familyId, ...active, title: contains }, take: 5 }),
      this.db.legacyReleaseRule.findUnique({ where: { familyId } }),
    ]);

    const citations: AskCitation[] = [
      ...assets.map((row) => ({ entityType: 'ASSET' as const, entityId: row.id, title: row.assetName })),
      ...members.map((row) => ({ entityType: 'FAMILY_MEMBER' as const, entityId: row.id, title: row.fullName })),
      ...documents.map((row) => ({ entityType: 'DOCUMENT' as const, entityId: row.id, title: row.fileName })),
      ...instructions.map((row) => ({ entityType: 'INSTRUCTION' as const, entityId: row.id, title: row.title })),
    ];
    if (legacy && query.toLowerCase().includes('legacy')) {
      citations.push({ entityType: 'LEGACY', entityId: legacy.id, title: 'Legacy release rule' });
    }
    return citations;
  }
}

export const aiRepository = new AiRepository(prisma);
