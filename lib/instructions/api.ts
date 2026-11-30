import { api, ApiError } from '@/lib/api/client';

export const instructionCategories = ['EMERGENCY', 'BANKING', 'INVESTMENTS', 'INSURANCE', 'PROPERTY', 'LEGAL', 'FAMILY', 'LEGACY', 'OTHER'] as const;
export type InstructionCategory = (typeof instructionCategories)[number];

export type FamilyInstruction = {
  id: string;
  familyId: string;
  createdById: string;
  category: InstructionCategory;
  title: string;
  instructionText: string;
  priorityOrder: number | null;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

export type InstructionInput = {
  category: InstructionCategory;
  title: string;
  instructionText: string;
  priorityOrder?: number;
  isActive?: boolean;
};

export function listInstructions(): Promise<FamilyInstruction[]> {
  return api<FamilyInstruction[]>('/instructions');
}

export function createInstruction(input: InstructionInput): Promise<FamilyInstruction> {
  return api<FamilyInstruction>('/instructions', { method: 'POST', body: input });
}

export function updateInstruction(id: string, input: Partial<InstructionInput>): Promise<FamilyInstruction> {
  return api<FamilyInstruction>(`/instructions/${id}`, { method: 'PATCH', body: input });
}

export function deleteInstruction(id: string): Promise<void> {
  return api<void>(`/instructions/${id}`, { method: 'DELETE' });
}

export function isMissingFamily(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}
