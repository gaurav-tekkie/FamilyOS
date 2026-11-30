import type { EmergencyContact } from '@prisma/client';
import { clean, iso } from '../../utils/http.js';
import { AppError } from '../../utils/app-error.js';
import type { MemberRepository } from '../family-members/member.repository.js';
import type { FamilyService } from '../families/family.service.js';
import type { EmergencyContactResponse, EmergencyContactWrite } from './emergency-contacts.types.js';
import type { EmergencyContactRepository } from './emergency-contacts.repository.js';

export class EmergencyContactService {
  constructor(
    private readonly contacts: EmergencyContactRepository,
    private readonly families: FamilyService,
    private readonly members: MemberRepository,
  ) {}

  async list(familyId: string, actorId: string, includeDeleted: boolean): Promise<EmergencyContactResponse[]> {
    await this.families.authorizeMember(familyId, actorId);
    return (await this.contacts.list(familyId, includeDeleted)).map(toContact);
  }

  async create(familyId: string, actorId: string, input: EmergencyContactWrite): Promise<EmergencyContactResponse> {
    await this.families.authorizeManager(familyId, actorId);
    await this.assertMember(familyId, input.familyMemberId);
    return toContact(await this.contacts.create({
      familyId,
      familyMemberId: input.familyMemberId ?? null,
      contactName: clean(input.contactName),
      phone: clean(input.phone),
      email: normalizeEmail(input.email),
      priorityOrder: input.priorityOrder ?? null,
      isExternal: input.isExternal ?? false,
      isDeleted: false,
    }));
  }

  async update(familyId: string, contactId: string, actorId: string, input: EmergencyContactWrite): Promise<EmergencyContactResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const current = await this.requireContact(familyId, contactId);
    if (input.familyMemberId !== undefined) {
      await this.assertMember(familyId, input.familyMemberId);
    }
    return toContact(await this.contacts.update(current.id, {
      familyMemberId: input.familyMemberId,
      contactName: input.contactName === undefined ? undefined : clean(input.contactName),
      phone: input.phone === undefined ? undefined : clean(input.phone),
      email: input.email === undefined ? undefined : normalizeEmail(input.email),
      priorityOrder: input.priorityOrder,
      isExternal: input.isExternal,
      updatedAt: new Date(),
    }));
  }

  async purge(familyId: string, contactId: string, actorId: string): Promise<void> {
    await this.families.authorizeManager(familyId, actorId);
    const contact = await this.contacts.findAny(familyId, contactId);
    if (!contact) throw new AppError(404, 'Not Found', 'Emergency contact not found');
    if (!contact.isDeleted) throw new AppError(400, 'Bad Request', 'Archive the contact before deleting it');
    try {
      await this.contacts.destroy(contact.id);
    } catch {
      throw new AppError(400, 'Bad Request', 'This contact could not be deleted');
    }
  }

  async remove(familyId: string, contactId: string, actorId: string): Promise<void> {
    await this.families.authorizeManager(familyId, actorId);
    const contact = await this.requireContact(familyId, contactId);
    await this.contacts.update(contact.id, { isDeleted: true, updatedAt: new Date() });
  }

  async restore(familyId: string, contactId: string, actorId: string): Promise<EmergencyContactResponse> {
    await this.families.authorizeManager(familyId, actorId);
    const contact = await this.contacts.findAny(familyId, contactId);
    if (!contact) {
      throw new AppError(404, 'Not Found', 'Emergency contact not found');
    }
    if (!contact.isDeleted) {
      return toContact(contact);
    }
    return toContact(await this.contacts.update(contact.id, { isDeleted: false, updatedAt: new Date() }));
  }

  private async requireContact(familyId: string, contactId: string): Promise<EmergencyContact> {
    const contact = await this.contacts.findInFamily(familyId, contactId);
    if (!contact) {
      throw new AppError(404, 'Not Found', 'Emergency contact not found');
    }
    return contact;
  }

  private async assertMember(familyId: string, memberId: string | null | undefined): Promise<void> {
    if (!memberId) {
      return;
    }
    const member = await this.members.findActiveById(familyId, memberId);
    if (!member) {
      throw new AppError(400, 'Bad Request', 'Family member must belong to this family');
    }
  }
}

function toContact(contact: EmergencyContact): EmergencyContactResponse {
  return {
    id: contact.id,
    familyId: contact.familyId,
    familyMemberId: contact.familyMemberId,
    contactName: contact.contactName,
    phone: contact.phone,
    email: contact.email,
    priorityOrder: contact.priorityOrder,
    isExternal: contact.isExternal ?? false,
    isDeleted: contact.isDeleted ?? false,
    createdAt: iso(contact.createdAt),
    updatedAt: iso(contact.updatedAt),
  };
}

function normalizeEmail(email: string | null | undefined): string | null {
  const trimmed = email?.trim().toLowerCase();
  return trimmed ? trimmed : null;
}
