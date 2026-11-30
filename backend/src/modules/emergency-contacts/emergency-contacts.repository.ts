import type { EmergencyContact, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const active = { OR: [{ isDeleted: false }, { isDeleted: null }] };

export class EmergencyContactRepository {
  constructor(private readonly db: PrismaClient) {}

  list(familyId: string, includeDeleted: boolean): Promise<EmergencyContact[]> {
    return this.db.emergencyContact.findMany({
      where: { familyId, ...(includeDeleted ? {} : active) },
      orderBy: { priorityOrder: 'asc' },
    });
  }

  findInFamily(familyId: string, contactId: string): Promise<EmergencyContact | null> {
    return this.db.emergencyContact.findFirst({ where: { id: contactId, familyId, ...active } });
  }

  findAny(familyId: string, contactId: string): Promise<EmergencyContact | null> {
    return this.db.emergencyContact.findFirst({ where: { id: contactId, familyId } });
  }

  create(data: Prisma.EmergencyContactUncheckedCreateInput): Promise<EmergencyContact> {
    return this.db.emergencyContact.create({ data });
  }

  destroy(id: string): Promise<EmergencyContact> {
    return this.db.emergencyContact.delete({ where: { id } });
  }

  update(id: string, data: Prisma.EmergencyContactUncheckedUpdateInput): Promise<EmergencyContact> {
    return this.db.emergencyContact.update({ where: { id }, data });
  }
}

export const emergencyContactRepository = new EmergencyContactRepository(prisma);
