import type { ConfidentialInstruction, ConfidentialInstructionAudit, FamilyInstruction, InstructionCategory } from '@prisma/client';
import { iso } from '../../utils/http.js';
import { AppError } from '../../utils/app-error.js';
import { familyRepository } from '../families/index.js';
import type { MemberRepository } from '../family-members/member.repository.js';
import type { FamilyService } from '../families/family.service.js';
import { recordActivity } from '../notifications/activity.js';
import { hasActiveNoteGrant } from '../legacy/legacy-access.js';
import { releaseConfidentialNow } from '../legacy/legacy-release.service.js';
import { canCreateOwnDocument, canDeleteDocument, canEditDocument } from '../vault/permissions.js';
import type { AuditResponse, ConfidentialResponse, ConfidentialWrite, InstructionResponse, InstructionWrite } from './instructions.types.js';
import type { InstructionRepository } from './instructions.repository.js';

export class InstructionService {
  constructor(
    private readonly instructions: InstructionRepository,
    private readonly families: FamilyService,
    private readonly members: MemberRepository,
  ) {}

  async list(familyId: string, actorId: string, includeDeleted: boolean, category?: InstructionCategory): Promise<InstructionResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    return (await this.instructions.list(familyId, includeDeleted, category)).map(toInstruction);
  }

  async create(familyId: string, actorId: string, input: InstructionWrite): Promise<InstructionResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    if (!input.category || !input.title || !input.instructionText) {
      throw new AppError(400, 'Bad Request', 'Category, title, and instruction text are required');
    }
    const saved = toInstruction(await this.instructions.create({
      familyId,
      createdById: actorId,
      category: input.category,
      title: input.title.trim(),
      instructionText: input.instructionText.trim(),
      priorityOrder: input.priorityOrder ?? 1,
      isActive: input.isActive ?? true,
      isDeleted: false,
    }));
    await recordActivity({
      familyId,
      actorId,
      title: 'Family instruction added',
      message: `${saved.title} was added.`,
      notificationType: 'SYSTEM',
      relatedEntityType: 'instruction',
      relatedEntityId: saved.id,
    });
    return saved;
  }

  async get(familyId: string, instructionId: string, actorId: string): Promise<InstructionResponse> {
    await this.families.authorizeMember(familyId, actorId);
    return toInstruction(await this.requireInstruction(familyId, instructionId));
  }

  async update(familyId: string, instructionId: string, actorId: string, input: InstructionWrite): Promise<InstructionResponse> {
    const current = await this.requireInstruction(familyId, instructionId);
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const saved = toInstruction(await this.instructions.update(current.id, {
      category: input.category,
      title: input.title?.trim(),
      instructionText: input.instructionText?.trim(),
      priorityOrder: input.priorityOrder,
      isActive: input.isActive,
      updatedAt: new Date(),
    }));
    await recordActivity({
      familyId,
      actorId,
      title: 'Family instruction updated',
      message: `${saved.title} was updated.`,
      notificationType: 'SYSTEM',
      relatedEntityType: 'instruction',
      relatedEntityId: saved.id,
    });
    return saved;
  }

  async remove(familyId: string, instructionId: string, actorId: string): Promise<void> {
    const current = await this.requireInstruction(familyId, instructionId);
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    await this.instructions.update(current.id, { isDeleted: true, archivedAt: new Date(), updatedAt: new Date() });
    await recordActivity({
      familyId,
      actorId,
      title: 'Family instruction archived',
      message: `${current.title} was archived.`,
      notificationType: 'SYSTEM',
      relatedEntityType: 'instruction',
      relatedEntityId: current.id,
    });
  }

  async restore(familyId: string, instructionId: string, actorId: string): Promise<InstructionResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const current = await this.instructions.findAnyInFamily(familyId, instructionId);
    if (!current) throw new AppError(404, 'Not Found', 'Instruction not found');
    const saved = toInstruction(await this.instructions.update(current.id, { isDeleted: false, archivedAt: null, updatedAt: new Date() }));
    await recordActivity({
      familyId,
      actorId,
      title: 'Family instruction restored',
      message: `${saved.title} was restored.`,
      notificationType: 'SYSTEM',
      relatedEntityType: 'instruction',
      relatedEntityId: saved.id,
    });
    return saved;
  }

  async listConfidential(familyId: string, actorId: string, includeDeleted: boolean): Promise<ConfidentialResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    await familyRepository.restoreOriginRecords(actorId, familyId);
    const rows = await this.instructions.listConfidential(familyId, includeDeleted);
    const extra = await this.instructions.findConfidentialByIds(await familyRepository.ownedRecordIds(actorId, familyId, 'confidential_instructions'));
    const merged = [...new Map([...rows, ...extra].map((row) => [row.id, row])).values()];
    const visible = [];
    for (const row of merged) {
      if (row.isDeleted && row.createdByUserId !== actorId) continue;
      if (await canReadNote(row, actorId)) visible.push(toConfidential(row, true));
    }
    return visible;
  }

  async createConfidential(familyId: string, actorId: string, input: ConfidentialWrite): Promise<ConfidentialResponse> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    if (membership.role === 'VIEWER') {
      throw new AppError(403, 'Forbidden', 'Viewers can read household records and cannot change them');
    }
    if (!canCreateOwnDocument(Boolean(membership))) {
      throw new AppError(403, 'Forbidden', 'Join the household before adding a record');
    }
    if (!input.instructionTitle || !input.instructionCategory || !input.instructionText || !input.releaseTrigger) {
      throw new AppError(400, 'Bad Request', 'Title, category, text, and release trigger are required');
    }
    await this.assertRecipient(familyId, input.recipientMemberId);
    const instruction = await this.instructions.createConfidential({
      familyId,
      createdByUserId: actorId,
      instructionTitle: input.instructionTitle.trim(),
      instructionCategory: input.instructionCategory,
      instructionText: input.instructionText.trim(),
      confidentialityLevel: input.confidentialityLevel ?? 'HIGH',
      releaseTrigger: input.releaseTrigger,
      releaseAfterDays: input.releaseAfterDays ?? null,
      accessScope: input.accessScope ?? 'FAMILY',
      recipientMemberId: input.recipientMemberId ?? null,
    });
    await familyRepository.stampOrigin('confidential_instructions', instruction.id);
    await this.instructions.addAudit({
      instructionId: instruction.id,
      performedByUserId: actorId,
      performedForMemberId: instruction.recipientMemberId,
      actionType: 'CREATED',
    });
    await recordActivity({
      familyId,
      actorId,
      title: 'Secure information added',
      message: `${instruction.instructionTitle} was added.`,
      notificationType: 'ACCESS',
      relatedEntityType: 'confidential_instruction',
      relatedEntityId: instruction.id,
      audience: 'actor',
    });
    return toConfidential(instruction, true);
  }

  async getConfidential(familyId: string, instructionId: string, actorId: string): Promise<ConfidentialResponse> {
    await this.families.authorizeMember(familyId, actorId);
    const instruction = await this.requireConfidential(familyId, instructionId, actorId);
    if (!await canReadNote(instruction, actorId)) throw new AppError(404, 'Not Found', 'Instruction not found');
    await this.instructions.addAudit({
      instructionId: instruction.id,
      performedByUserId: actorId,
      performedForMemberId: instruction.recipientMemberId,
      actionType: 'VIEWED',
    });
    return toConfidential(instruction, true);
  }

  async updateConfidential(familyId: string, instructionId: string, actorId: string, input: ConfidentialWrite): Promise<ConfidentialResponse> {
    const current = await this.requireConfidential(familyId, instructionId, actorId);
    await this.assertInstructionEdit(familyId, actorId, current.createdByUserId);
    if (input.recipientMemberId !== undefined) await this.assertRecipient(familyId, input.recipientMemberId);
    const instruction = await this.instructions.updateConfidential(current.id, {
      instructionTitle: input.instructionTitle?.trim(),
      instructionCategory: input.instructionCategory,
      instructionText: input.instructionText?.trim(),
      confidentialityLevel: input.confidentialityLevel,
      releaseTrigger: input.releaseTrigger,
      releaseAfterDays: input.releaseAfterDays,
      accessScope: input.accessScope,
      recipientMemberId: input.recipientMemberId,
      isActive: input.isActive,
      updatedAt: new Date(),
    });
    await this.instructions.addAudit({
      instructionId: instruction.id,
      performedByUserId: actorId,
      performedForMemberId: instruction.recipientMemberId,
      actionType: 'UPDATED',
    });
    await recordActivity({
      familyId,
      actorId,
      title: 'Secure information updated',
      message: `${instruction.instructionTitle} was updated.`,
      notificationType: 'ACCESS',
      relatedEntityType: 'confidential_instruction',
      relatedEntityId: instruction.id,
      audience: 'actor',
    });
    return toConfidential(instruction, true);
  }

  async removeConfidential(familyId: string, instructionId: string, actorId: string): Promise<void> {
    const current = await this.requireConfidential(familyId, instructionId, actorId);
    await this.assertInstructionDelete(familyId, actorId, current.createdByUserId);
    await this.instructions.updateConfidential(current.id, { isDeleted: true, archivedAt: new Date(), updatedAt: new Date() });
    await this.instructions.addAudit({
      instructionId: current.id,
      performedByUserId: actorId,
      performedForMemberId: current.recipientMemberId,
      actionType: 'DELETED',
    });
    await recordActivity({
      familyId,
      actorId,
      title: 'Secure information removed',
      message: `${current.instructionTitle} was removed.`,
      notificationType: 'ACCESS',
      relatedEntityType: 'confidential_instruction',
      relatedEntityId: current.id,
      audience: 'actor',
    });
  }

  async restoreConfidential(familyId: string, instructionId: string, actorId: string): Promise<ConfidentialResponse> {
    const current = await this.instructions.findAnyConfidential(familyId, instructionId);
    if (!current) throw new AppError(404, 'Not Found', 'Instruction not found');
    await this.assertInstructionDelete(familyId, actorId, current.createdByUserId);
    const instruction = await this.instructions.updateConfidential(current.id, { isDeleted: false, archivedAt: null, updatedAt: new Date() });
    await this.instructions.addAudit({
      instructionId: instruction.id,
      performedByUserId: actorId,
      performedForMemberId: instruction.recipientMemberId,
      actionType: 'UPDATED',
    });
    await recordActivity({
      familyId,
      actorId,
      title: 'Secure information restored',
      message: `${instruction.instructionTitle} was restored.`,
      notificationType: 'ACCESS',
      relatedEntityType: 'confidential_instruction',
      relatedEntityId: instruction.id,
      audience: 'actor',
    });
    return toConfidential(instruction, true);
  }

  async release(familyId: string, instructionId: string, actorId: string, password?: string): Promise<ConfidentialResponse> {
    await this.families.authorizeMember(familyId, actorId);
    await releaseConfidentialNow(familyId, actorId, instructionId, password);
    const instruction = await this.requireConfidential(familyId, instructionId, actorId);
    await this.instructions.addAudit({
      instructionId: instruction.id,
      performedByUserId: actorId,
      performedForMemberId: instruction.recipientMemberId,
      actionType: 'RELEASED',
    });
    return toConfidential(instruction, true);
  }

  async audit(familyId: string, instructionId: string, actorId: string): Promise<AuditResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    const instruction = await this.requireConfidential(familyId, instructionId, actorId);
    if (!await canReadNote(instruction, actorId)) throw new AppError(404, 'Not Found', 'Instruction not found');
    return (await this.instructions.listAudit(instructionId)).map(toAudit);
  }

  private async requireInstruction(familyId: string, instructionId: string): Promise<FamilyInstruction> {
    const instruction = await this.instructions.findInFamily(familyId, instructionId);
    if (!instruction) throw new AppError(404, 'Not Found', 'Instruction not found');
    return instruction;
  }

  private async requireConfidential(familyId: string, instructionId: string, actorId: string): Promise<ConfidentialInstruction> {
    const instruction = await this.instructions.findConfidential(familyId, instructionId) ?? await this.ownedNote(actorId, instructionId);
    if (!instruction) throw new AppError(404, 'Not Found', 'Instruction not found');
    return instruction;
  }

  private async ownedNote(actorId: string, instructionId: string): Promise<ConfidentialInstruction | null> {
    const instruction = await this.instructions.findConfidentialById(instructionId);
    if (!instruction || instruction.createdByUserId !== actorId) return null;
    return instruction;
  }

  private async assertInstructionEdit(familyId: string, actorId: string, createdBy: string): Promise<void> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    if (membership.role === 'VIEWER') {
      throw new AppError(403, 'Forbidden', 'Viewers can read household records and cannot change them');
    }
    if (canEditDocument({
      actorId,
      createdByUserId: createdBy,
      visibility: 'PRIVATE',
      sharedWithActor: false,
      legacyReleased: false,
      actorIsExecutor: false,
    })) return;
    throw new AppError(403, 'Forbidden', 'You can update records you created or that were shared with you');
  }

  private async assertInstructionDelete(familyId: string, actorId: string, createdBy: string): Promise<void> {
    const membership = await this.families.authorizeMember(familyId, actorId);
    if (membership.role === 'VIEWER') {
      throw new AppError(403, 'Forbidden', 'Viewers can read household records and cannot change them');
    }
    if (canDeleteDocument(actorId, createdBy)) return;
    throw new AppError(403, 'Forbidden', 'Only the person who created this record can delete it');
  }

  private async assertRecipient(familyId: string, memberId: string | null | undefined): Promise<void> {
    if (!memberId) return;
    const member = await this.members.findActiveById(familyId, memberId);
    if (!member) throw new AppError(400, 'Bad Request', 'Recipient must be an active member of this family');
  }
}

async function canReadNote(instruction: ConfidentialInstruction, actorId: string): Promise<boolean> {
  if (instruction.createdByUserId === actorId) return true;
  return hasActiveNoteGrant(actorId, instruction.familyId, instruction.id);
}

function toInstruction(instruction: FamilyInstruction): InstructionResponse {
  return {
    id: instruction.id,
    familyId: instruction.familyId,
    createdById: instruction.createdById,
    category: instruction.category,
    title: instruction.title,
    instructionText: instruction.instructionText,
    priorityOrder: instruction.priorityOrder,
    isActive: instruction.isActive ?? true,
    isDeleted: instruction.isDeleted ?? false,
    createdAt: iso(instruction.createdAt),
    updatedAt: iso(instruction.updatedAt),
  };
}

function toConfidential(instruction: ConfidentialInstruction, readable: boolean): ConfidentialResponse {
  return {
    id: instruction.id,
    familyId: instruction.familyId,
    createdByUserId: instruction.createdByUserId,
    instructionTitle: instruction.instructionTitle,
    instructionCategory: instruction.instructionCategory,
    instructionText: readable ? instruction.instructionText : null,
    confidentialityLevel: instruction.confidentialityLevel,
    releaseTrigger: instruction.releaseTrigger,
    releaseAfterDays: instruction.releaseAfterDays,
    accessScope: instruction.accessScope,
    recipientMemberId: instruction.recipientMemberId,
    isActive: instruction.isActive,
    isReleased: instruction.isReleased,
    isDeleted: instruction.isDeleted,
    releasedAt: iso(instruction.releasedAt),
    createdAt: instruction.createdAt.toISOString(),
    updatedAt: instruction.updatedAt.toISOString(),
  };
}

function toAudit(audit: ConfidentialInstructionAudit): AuditResponse {
  return {
    id: audit.id,
    instructionId: audit.instructionId,
    performedByUserId: audit.performedByUserId,
    performedForMemberId: audit.performedForMemberId,
    actionType: audit.actionType,
    actionComments: audit.actionComments,
    actionTimestamp: audit.actionTimestamp.toISOString(),
  };
}
