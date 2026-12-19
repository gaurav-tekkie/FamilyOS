import type {
  ConfidentialInstruction,
  ConfidentialInstructionAction,
  ConfidentialInstructionAudit,
  FamilyInstruction,
  InstructionCategory,
  Prisma,
  PrismaClient,
} from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const active = { OR: [{ isDeleted: false }, { isDeleted: null }] };

export class InstructionRepository {
  constructor(private readonly db: PrismaClient) {}

  list(familyId: string, includeDeleted: boolean, category?: InstructionCategory): Promise<FamilyInstruction[]> {
    return this.db.familyInstruction.findMany({
      where: { familyId, ...(includeDeleted ? {} : active), ...(category ? { category } : {}) },
      orderBy: { priorityOrder: 'asc' },
    });
  }

  findInFamily(familyId: string, instructionId: string): Promise<FamilyInstruction | null> {
    return this.db.familyInstruction.findFirst({ where: { id: instructionId, familyId, ...active } });
  }

  findAnyInFamily(familyId: string, instructionId: string): Promise<FamilyInstruction | null> {
    return this.db.familyInstruction.findFirst({ where: { id: instructionId, familyId } });
  }

  create(data: Prisma.FamilyInstructionUncheckedCreateInput): Promise<FamilyInstruction> {
    return this.db.familyInstruction.create({ data });
  }

  update(id: string, data: Prisma.FamilyInstructionUncheckedUpdateInput): Promise<FamilyInstruction> {
    return this.db.familyInstruction.update({ where: { id }, data });
  }

  listConfidential(familyId: string, includeDeleted: boolean): Promise<ConfidentialInstruction[]> {
    return this.db.confidentialInstruction.findMany({
      where: { familyId, ...(includeDeleted ? {} : { isDeleted: false }) },
      orderBy: { createdAt: 'desc' },
    });
  }

  findConfidentialByIds(ids: string[]): Promise<ConfidentialInstruction[]> {
    if (ids.length === 0) return Promise.resolve([]);
    return this.db.confidentialInstruction.findMany({ where: { id: { in: ids }, isDeleted: false } });
  }

  findConfidentialById(instructionId: string): Promise<ConfidentialInstruction | null> {
    return this.db.confidentialInstruction.findFirst({ where: { id: instructionId, isDeleted: false } });
  }

  findConfidential(familyId: string, instructionId: string): Promise<ConfidentialInstruction | null> {
    return this.db.confidentialInstruction.findFirst({ where: { id: instructionId, familyId, isDeleted: false } });
  }

  findAnyConfidential(familyId: string, instructionId: string): Promise<ConfidentialInstruction | null> {
    return this.db.confidentialInstruction.findFirst({ where: { id: instructionId, familyId } });
  }

  createConfidential(data: Prisma.ConfidentialInstructionUncheckedCreateInput): Promise<ConfidentialInstruction> {
    return this.db.confidentialInstruction.create({ data });
  }

  updateConfidential(id: string, data: Prisma.ConfidentialInstructionUncheckedUpdateInput): Promise<ConfidentialInstruction> {
    return this.db.confidentialInstruction.update({ where: { id }, data });
  }

  addAudit(data: {
    instructionId: string;
    performedByUserId: string;
    performedForMemberId?: string | null;
    actionType: ConfidentialInstructionAction;
    actionComments?: string | null;
  }): Promise<ConfidentialInstructionAudit> {
    return this.db.confidentialInstructionAudit.create({ data });
  }

  listAudit(instructionId: string): Promise<ConfidentialInstructionAudit[]> {
    return this.db.confidentialInstructionAudit.findMany({ where: { instructionId }, orderBy: { actionTimestamp: 'desc' } });
  }
}

export const instructionRepository = new InstructionRepository(prisma);
