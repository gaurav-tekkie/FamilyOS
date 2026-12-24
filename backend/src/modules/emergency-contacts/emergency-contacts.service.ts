import type { EmergencyContact } from '@prisma/client';
import { clean, iso } from '../../utils/http.js';
import { AppError } from '../../utils/app-error.js';
import { MOBILE_MESSAGE, nationalMobile, serviceNumber } from '../../utils/phone.js';
import type { MemberRepository } from '../family-members/member.repository.js';
import type { FamilyService } from '../families/family.service.js';
import { recordActivity } from '../notifications/activity.js';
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
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    await this.assertMember(familyId, input.familyMemberId);
    const saved = toContact(await this.contacts.create({
      familyId,
      familyMemberId: input.familyMemberId ?? null,
      contactName: clean(input.contactName),
      phone: contactPhone(input.phone, input.contactType),
      email: normalizeEmail(input.email),
      contactType: normalizeType(input.contactType),
      address: clean(input.address),
      priorityOrder: input.priorityOrder ?? priorityFor(input.contactType),
      isExternal: input.isExternal ?? false,
      isDeleted: false,
    }));
    await recordActivity({
      familyId,
      actorId,
      title: 'Emergency contact added',
      message: `${saved.contactName || 'A contact'} was added.`,
      notificationType: 'EMERGENCY',
      relatedEntityType: 'emergency_contact',
      relatedEntityId: saved.id,
    });
    return saved;
  }

  async update(familyId: string, contactId: string, actorId: string, input: EmergencyContactWrite): Promise<EmergencyContactResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const current = await this.requireContact(familyId, contactId);
    if (input.familyMemberId !== undefined) {
      await this.assertMember(familyId, input.familyMemberId);
    }
    const saved = toContact(await this.contacts.update(current.id, {
      familyMemberId: input.familyMemberId,
      contactName: input.contactName === undefined ? undefined : clean(input.contactName),
      phone: input.phone === undefined ? undefined : contactPhone(input.phone, input.contactType ?? current.contactType),
      email: input.email === undefined ? undefined : normalizeEmail(input.email),
      contactType: input.contactType === undefined ? undefined : normalizeType(input.contactType),
      address: input.address === undefined ? undefined : clean(input.address),
      priorityOrder: input.priorityOrder === undefined ? (input.contactType === undefined ? undefined : priorityFor(input.contactType)) : input.priorityOrder,
      isExternal: input.isExternal,
      updatedAt: new Date(),
    }));
    await recordActivity({
      familyId,
      actorId,
      title: 'Emergency contact updated',
      message: `${saved.contactName || 'A contact'} was updated.`,
      notificationType: 'EMERGENCY',
      relatedEntityType: 'emergency_contact',
      relatedEntityId: saved.id,
    });
    return saved;
  }

  async purge(familyId: string, contactId: string, actorId: string): Promise<void> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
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
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const contact = await this.requireContact(familyId, contactId);
    await this.contacts.update(contact.id, { isDeleted: true, archivedAt: new Date(), updatedAt: new Date() });
    await recordActivity({
      familyId,
      actorId,
      title: 'Emergency contact archived',
      message: `${contact.contactName || 'A contact'} was archived.`,
      notificationType: 'EMERGENCY',
      relatedEntityType: 'emergency_contact',
      relatedEntityId: contact.id,
    });
  }

  async restore(familyId: string, contactId: string, actorId: string): Promise<EmergencyContactResponse> {
    await this.families.authorizeHouseholdProfile(familyId, actorId);
    const contact = await this.contacts.findAny(familyId, contactId);
    if (!contact) {
      throw new AppError(404, 'Not Found', 'Emergency contact not found');
    }
    if (!contact.isDeleted) {
      return toContact(contact);
    }
    const saved = toContact(await this.contacts.update(contact.id, { isDeleted: false, archivedAt: null, updatedAt: new Date() }));
    await recordActivity({
      familyId,
      actorId,
      title: 'Emergency contact restored',
      message: `${saved.contactName || 'A contact'} was restored.`,
      notificationType: 'EMERGENCY',
      relatedEntityType: 'emergency_contact',
      relatedEntityId: saved.id,
    });
    return saved;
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
    contactType: contact.contactType,
    address: contact.address,
    priorityOrder: contact.priorityOrder,
    isExternal: contact.isExternal ?? false,
    isDeleted: contact.isDeleted ?? false,
    createdAt: iso(contact.createdAt),
    updatedAt: iso(contact.updatedAt),
  };
}

function contactPhone(value: string | null | undefined, contactType?: string | null): string {
  const mobile = nationalMobile(value);
  if (mobile) return mobile;
  if (contactType === 'DOCTOR' || contactType === 'HOSPITAL') {
    const service = serviceNumber(value);
    if (service) return service;
    const digits = value?.replace(/\D/g, '') ?? '';
    if (digits.length >= 6 && digits.length <= 15) return digits;
  }
  throw new AppError(400, 'Bad Request', contactType === 'DOCTOR' || contactType === 'HOSPITAL'
    ? 'Enter a phone number for this contact'
    : MOBILE_MESSAGE);
}

function normalizeType(value: string | null | undefined): string | null {
  const type = value?.trim().toUpperCase();
  return type === 'PRIMARY' || type === 'SECONDARY' || type === 'DOCTOR' || type === 'HOSPITAL' || type === 'OTHER' ? type : null;
}

function priorityFor(value: string | null | undefined): number | null {
  if (value === 'PRIMARY') return 1;
  if (value === 'SECONDARY') return 2;
  return null;
}

function normalizeEmail(email: string | null | undefined): string | null {
  const trimmed = email?.trim().toLowerCase();
  return trimmed ? trimmed : null;
}
