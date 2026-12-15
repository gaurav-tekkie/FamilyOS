import type { Family, FamilyMember, FamilyMembership, FamilyRole, Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { phoneKey } from '../../utils/phone.js';

export type UpdateFamilyData = {
  familyName?: string;
  inactivityThresholdDays?: number;
};

export type CreateMembershipData = {
  familyId: string;
  userId: string;
  role: FamilyRole;
};

export class FamilyRepository {
  constructor(private readonly db: PrismaClient) {}

  findById(id: string): Promise<Family | null> {
    return this.db.family.findUnique({ where: { id } });
  }

  listForUser(userId: string): Promise<Family[]> {
    return this.db.family.findMany({
      where: { memberships: { some: { userId } } },
      orderBy: { familyName: 'asc' },
    });
  }

  async findPrimaryMembership(userId: string): Promise<Prisma.FamilyMembershipGetPayload<{ include: { family: true } }> | null> {
    const rows = await this.db.familyMembership.findMany({
      where: { userId },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
      include: { family: true },
    });
    if (rows.length <= 1) return rows[0] ?? null;
    const familyIds = rows.map((row) => row.familyId);
    const [otherMembers, otherAccounts] = await Promise.all([
      this.db.familyMember.groupBy({
        by: ['familyId'],
        where: {
          familyId: { in: familyIds },
          isDeleted: false,
          OR: [{ userId: null }, { userId: { not: userId } }],
        },
        _count: { _all: true },
      }),
      this.db.familyMembership.groupBy({
        by: ['familyId'],
        where: { familyId: { in: familyIds }, userId: { not: userId } },
        _count: { _all: true },
      }),
    ]);
    const sharedIds = new Set<string>([
      ...otherMembers.filter((row) => row._count._all > 0).map((row) => row.familyId),
      ...otherAccounts.filter((row) => row._count._all > 0).map((row) => row.familyId),
    ]);
    return rows.find((row) => sharedIds.has(row.familyId)) ?? rows[0] ?? null;
  }

  createWithOwner(familyName: string, userId: string, inactivityThresholdDays?: number): Promise<Family> {
    return this.db.family.create({
      data: {
        familyName,
        inactivityThresholdDays: inactivityThresholdDays ?? 180,
        memberships: {
          create: { userId, role: 'OWNER' },
        },
      },
    });
  }

  checkIn(id: string): Promise<Family> {
    return this.db.family.update({
      where: { id },
      data: {
        lastCheckInAt: new Date(),
        updatedAt: new Date(),
      },
    });
  }

  update(id: string, data: UpdateFamilyData): Promise<Family> {
    return this.db.family.update({
      where: { id },
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });
  }

  findMembership(familyId: string, userId: string): Promise<FamilyMembership | null> {
    return this.db.familyMembership.findUnique({
      where: { familyId_userId: { familyId, userId } },
    });
  }

  listMemberships(familyId: string): Promise<FamilyMembership[]> {
    return this.db.familyMembership.findMany({
      where: { familyId },
      orderBy: { joinedAt: 'asc' },
    });
  }

  findMembershipById(familyId: string, membershipId: string): Promise<FamilyMembership | null> {
    return this.db.familyMembership.findFirst({
      where: { id: membershipId, familyId },
    });
  }

  createMembership(data: CreateMembershipData): Promise<FamilyMembership> {
    return this.db.familyMembership.create({ data });
  }

  updateMembershipRole(id: string, role: FamilyRole): Promise<FamilyMembership> {
    return this.db.familyMembership.update({
      where: { id },
      data: { role },
    });
  }

  /** Demote any other Owner first. The one-owner index rejects a second Owner row. */
  appointOwner(familyId: string, nextOwnerUserId: string, nextMembershipId: string): Promise<FamilyMembership> {
    return this.db.$transaction(async (tx) => {
      const previousOwners = await tx.familyMembership.findMany({
        where: { familyId, role: 'OWNER', userId: { not: nextOwnerUserId } },
      });
      for (const previous of previousOwners) {
        await tx.familyMembership.update({ where: { id: previous.id }, data: { role: 'ADMIN' } });
        await tx.familyMember.updateMany({
          where: { familyId, userId: previous.userId, isDeleted: false },
          data: { accessLevel: 4, isExecutor: false, updatedAt: new Date() },
        });
      }
      return tx.familyMembership.update({
        where: { id: nextMembershipId },
        data: { role: 'OWNER' },
      });
    });
  }

  /** Personal records stay with their creator. The household loses shared and legacy access. */
  async revokeCreatorSharing(familyId: string, userId: string): Promise<void> {
    const documents = await this.db.document.findMany({
      where: { familyId, OR: [{ createdByUserId: userId }, { createdByUserId: null, uploadedById: userId }] },
      select: { id: true },
    });
    const documentIds = documents.map((document) => document.id);
    if (documentIds.length > 0) {
      await this.db.document.updateMany({
        where: { id: { in: documentIds } },
        data: { visibility: 'PRIVATE', isSharedWithFamily: false },
      });
      await this.db.documentShare.deleteMany({ where: { documentId: { in: documentIds } } });
    }
    await this.db.documentShare.deleteMany({ where: { sharedWithUserId: userId, document: { familyId } } });
    const assets = await this.db.financialAsset.findMany({
      where: { familyId, createdByUserId: userId },
      select: { id: true },
    });
    const assetIds = assets.map((asset) => asset.id);
    if (assetIds.length > 0) {
      await this.db.financialAsset.updateMany({
        where: { id: { in: assetIds } },
        data: { visibility: 'PRIVATE', familyAccessible: false, updatedAt: new Date() },
      });
      await this.db.assetShare.deleteMany({ where: { assetId: { in: assetIds } } });
      await this.db.document.updateMany({
        where: { assetId: { in: assetIds } },
        data: { visibility: 'PRIVATE', isSharedWithFamily: false },
      });
    }
    await this.db.assetShare.deleteMany({ where: { sharedWithUserId: userId, asset: { familyId } } });
    await this.db.confidentialInstruction.updateMany({
      where: { familyId, createdByUserId: userId, isDeleted: false },
      data: { isReleased: false, releasedAt: null, updatedAt: new Date() },
    });
  }

  /** Previous household owners stay Full Access: ADMIN membership and access level 4. */
  async makeFullAccess(familyId: string, userId: string): Promise<void> {
    const membership = await this.findMembership(familyId, userId);
    if (membership?.role === 'OWNER') {
      await this.updateMembershipRole(membership.id, 'ADMIN');
    }
    await this.db.familyMember.updateMany({
      where: { familyId, userId, isDeleted: false },
      data: { accessLevel: 4, isExecutor: false, updatedAt: new Date() },
    });
  }

  deleteMembership(id: string): Promise<FamilyMembership> {
    return this.db.familyMembership.delete({ where: { id } });
  }

  countRole(familyId: string, role: FamilyRole): Promise<number> {
    return this.db.familyMembership.count({ where: { familyId, role } });
  }

  async findProfilesForClaim(email: string | null, mobileKey: string | null): Promise<FamilyMember[]> {
    if (!email && !mobileKey) return [];
    const ids = await this.db.$queryRaw<{ id: string }[]>`
      SELECT id::text AS id
      FROM family_members
      WHERE is_deleted = false
        AND (
          (${email}::text IS NOT NULL AND email IS NOT NULL AND lower(email) = lower(${email}::text))
          OR (
            ${mobileKey}::text IS NOT NULL
            AND mobile IS NOT NULL
            AND right(regexp_replace(mobile, '[^0-9]', '', 'g'), 10) = ${mobileKey}::text
          )
        )
    `;
    if (ids.length === 0) return [];
    const rows = await this.db.familyMember.findMany({ where: { id: { in: ids.map((row) => row.id) } } });
    return rows.filter((member) => {
      const emailMatches = Boolean(email && member.email?.trim().toLowerCase() === email);
      const mobileMatches = Boolean(mobileKey && phoneKey(member.mobile) === mobileKey);
      return emailMatches || mobileMatches;
    });
  }

  linkMemberUser(memberId: string, userId: string): Promise<FamilyMember> {
    return this.db.familyMember.update({
      where: { id: memberId },
      data: { userId, linkEnabled: true, updatedAt: new Date() },
    });
  }

  createOwnerProfile(input: { familyId: string; userId: string; fullName: string; mobile: string | null; email: string | null }): Promise<FamilyMember> {
    return this.db.familyMember.create({
      data: {
        familyId: input.familyId,
        userId: input.userId,
        fullName: input.fullName,
        mobile: input.mobile,
        email: input.email,
        relationship: 'SELF',
        linkEnabled: true,
        isDeleted: false,
      },
    });
  }

  disableAutoLink(familyId: string, userId: string): Promise<unknown> {
    return this.db.familyMember.updateMany({
      where: { familyId, userId, isDeleted: false },
      data: { linkEnabled: false, userId: null, updatedAt: new Date() },
    });
  }

  legacyReleased(familyId: string): Promise<boolean> {
    return this.db.legacyReleaseRule.findUnique({ where: { familyId }, select: { status: true } })
      .then((rule) => rule?.status === 'ACTIVE');
  }

  actorDocumentShares(familyId: string, userId: string): Promise<{ documentId: string; canEdit: boolean }[]> {
    return this.db.documentShare.findMany({
      where: { sharedWithUserId: userId, document: { familyId } },
      select: { documentId: true, canEdit: true },
    });
  }

  actorAssetShares(familyId: string, userId: string): Promise<{ assetId: string; canEdit: boolean }[]> {
    return this.db.assetShare.findMany({
      where: { sharedWithUserId: userId, asset: { familyId } },
      select: { assetId: true, canEdit: true },
    });
  }

  listActiveMembers(familyId: string): Promise<FamilyMember[]> {
    return this.db.familyMember.findMany({
      where: { familyId, isDeleted: false },
      orderBy: { createdAt: 'asc' },
    });
  }

  detachProfiles(familyId: string, userId: string): Promise<unknown> {
    return this.db.familyMember.updateMany({
      where: { familyId, userId, isDeleted: false },
      data: { isDeleted: true, linkEnabled: false, userId: null, updatedAt: new Date() },
    });
  }

  async movePersonalRecords(sourceFamilyId: string, userId: string, targetFamilyId: string, targetMemberId: string): Promise<void> {
    const profiles = await this.db.familyMember.findMany({
      where: { familyId: sourceFamilyId, userId, isDeleted: false },
      select: { id: true },
    });
    const memberIds = profiles.map((row) => row.id);
    const notDeleted = { OR: [{ isDeleted: false }, { isDeleted: null }] };
    const ownedDocuments = await this.db.document.findMany({
      where: {
        familyId: sourceFamilyId,
        AND: [
          notDeleted,
          {
            OR: [
              ...(memberIds.length > 0 ? [{ ownerMemberId: { in: memberIds } }] : []),
              { ownerMemberId: null, OR: [{ createdByUserId: userId }, { uploadedById: userId }] },
            ],
          },
        ],
      },
    });
    const ownedAssets = memberIds.length === 0 ? [] : await this.db.financialAsset.findMany({
      where: { familyId: sourceFamilyId, ownerMemberId: { in: memberIds }, ...notDeleted },
    });
    const movingAssets = new Set(ownedAssets.map((asset) => asset.id));
    for (const document of ownedDocuments) {
      const keepAsset = Boolean(document.assetId && movingAssets.has(document.assetId));
      await this.db.document.update({
        where: { id: document.id },
        data: {
          family: { connect: { id: targetFamilyId } },
          owner: { connect: { id: targetMemberId } },
          createdByUser: { connect: { id: userId } },
          visibility: 'PRIVATE',
          isSharedWithFamily: false,
          ...(document.assetId && !keepAsset ? { asset: { disconnect: true } } : {}),
        },
      });
    }
    for (const asset of ownedAssets) {
      await this.db.financialAsset.update({
        where: { id: asset.id },
        data: {
          family: { connect: { id: targetFamilyId } },
          owner: { connect: { id: targetMemberId } },
          createdByUser: { connect: { id: userId } },
          visibility: 'PRIVATE',
          familyAccessible: false,
          updatedAt: new Date(),
        },
      });
    }
    if (memberIds.length > 0) {
      await this.db.emergencyContact.updateMany({
        where: { familyId: sourceFamilyId, familyMemberId: { in: memberIds } },
        data: { familyId: targetFamilyId, familyMemberId: targetMemberId, updatedAt: new Date() },
      });
    }
    const confidential = await this.db.confidentialInstruction.findMany({
      where: { familyId: sourceFamilyId, createdByUserId: userId, isDeleted: false },
    });
    for (const instruction of confidential) {
      const recipientMoves = Boolean(instruction.recipientMemberId && memberIds.includes(instruction.recipientMemberId));
      await this.db.confidentialInstruction.update({
        where: { id: instruction.id },
        data: {
          family: { connect: { id: targetFamilyId } },
          recipient: recipientMoves ? { connect: { id: targetMemberId } } : { disconnect: true },
          updatedAt: new Date(),
        },
      });
    }
  }

  recordAudit(input: { familyId: string; actorUserId: string | null; eventType: string; message: string }): Promise<unknown> {
    return this.db.familyAuditEvent.create({ data: input });
  }

  listAudit(familyId: string): Promise<{ id: string; familyId: string; actorUserId: string | null; eventType: string; message: string; createdAt: Date }[]> {
    return this.db.familyAuditEvent.findMany({
      where: { familyId },
      orderBy: { createdAt: 'asc' },
    });
  }

  listDocuments(familyId: string) {
    return this.db.document.findMany({
      where: { familyId, OR: [{ isDeleted: false }, { isDeleted: null }] },
    });
  }

  listAssets(familyId: string) {
    return this.db.financialAsset.findMany({
      where: { familyId, OR: [{ isDeleted: false }, { isDeleted: null }] },
    });
  }

  listInstructions(familyId: string) {
    return this.db.familyInstruction.findMany({
      where: { familyId, OR: [{ isDeleted: false }, { isDeleted: null }] },
    });
  }

  async discardSoloOwnedFamilies(userId: string): Promise<void> {
    const memberships = await this.db.familyMembership.findMany({
      where: { userId },
      select: { familyId: true, role: true },
    });
    if (memberships.length < 2) return;
    for (const membership of memberships) {
      if (membership.role !== 'OWNER') continue;
      const familyId = membership.familyId;
      const [otherMemberships, members] = await Promise.all([
        this.db.familyMembership.count({ where: { familyId, userId: { not: userId } } }),
        this.db.familyMember.findMany({ where: { familyId, isDeleted: false }, select: { userId: true } }),
      ]);
      if (otherMemberships > 0 || members.some((member) => member.userId !== userId)) continue;
      const [documents, assets, instructions, confidential, contacts] = await Promise.all([
        this.db.document.count({ where: { familyId } }),
        this.db.financialAsset.count({ where: { familyId } }),
        this.db.familyInstruction.count({ where: { familyId } }),
        this.db.confidentialInstruction.count({ where: { familyId } }),
        this.db.emergencyContact.count({ where: { familyId } }),
      ]);
      if (documents > 0 || assets > 0 || instructions > 0 || confidential > 0 || contacts > 0) continue;
      await this.db.family.delete({ where: { id: familyId } });
    }
  }
}

export const familyRepository = new FamilyRepository(prisma);
