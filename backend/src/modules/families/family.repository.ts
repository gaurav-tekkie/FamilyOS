import { Prisma, type Family, type FamilyMember, type FamilyMembership, type FamilyRole, type PrismaClient } from '@prisma/client';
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

  withClient(db: Prisma.TransactionClient): FamilyRepository {
    return new FamilyRepository(db as unknown as PrismaClient);
  }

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
    const shared = rows.find((row) => sharedIds.has(row.familyId));
    if (shared) return shared;
    return [...rows].sort((left, right) => (right.joinedAt?.getTime() ?? 0) - (left.joinedAt?.getTime() ?? 0))[0] ?? null;
  }

  /** The household she owns alone, preferring the one she joined most recently. */
  async soloHome(userId: string, exceptFamilyId: string): Promise<{ id: string; familyName: string; profileId: string | null } | null> {
    const memberships = await this.db.familyMembership.findMany({
      where: { userId, role: 'OWNER', familyId: { not: exceptFamilyId } },
      orderBy: { joinedAt: 'desc' },
      include: { family: true },
    });
    for (const membership of memberships) {
      const others = await this.db.familyMembership.count({
        where: { familyId: membership.familyId, userId: { not: userId } },
      });
      if (others > 0) continue;
      const profile = await this.db.familyMember.findFirst({
        where: { familyId: membership.familyId, userId, isDeleted: false },
        orderBy: { createdAt: 'asc' },
      });
      return { id: membership.familyId, familyName: membership.family.familyName, profileId: profile?.id ?? null };
    }
    return null;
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
      where: { familyId, createdByUserId: userId },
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
    return this.db.legacyReleaseRule.findFirst({ where: { familyId, status: 'ACTIVE' }, select: { id: true } })
      .then((rule) => rule != null);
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

  /** Records that started in this household come back. Records created after leaving stay where they are. */
  async restoreOriginRecords(userId: string, targetFamilyId: string): Promise<void> {
    const profile = await this.db.familyMember.findFirst({
      where: { familyId: targetFamilyId, userId, isDeleted: false },
      orderBy: { createdAt: 'asc' },
    });
    if (!profile) return;
    const restoredIds: string[] = [];
    const assets = await this.db.$queryRaw<{ id: string; familyId: string }[]>`
      SELECT id::text AS id, family_id::text AS "familyId"
      FROM financial_assets
      WHERE origin_family_id = ${targetFamilyId}::uuid
        AND family_id <> ${targetFamilyId}::uuid
        AND created_by_user_id = ${userId}::uuid
        AND (is_deleted = false OR is_deleted IS NULL)
    `;
    for (const asset of assets) {
      if (!(await this.soleHousehold(asset.familyId, userId))) continue;
      await this.db.financialAsset.update({
        where: { id: asset.id },
        data: {
          family: { connect: { id: targetFamilyId } },
          owner: { connect: { id: profile.id } },
          visibility: 'PRIVATE',
          familyAccessible: false,
          updatedAt: new Date(),
        },
      });
      await this.db.assetShare.deleteMany({ where: { assetId: asset.id } });
      restoredIds.push(asset.id);
    }
    const documents = await this.db.$queryRaw<{ id: string; familyId: string }[]>`
      SELECT id::text AS id, family_id::text AS "familyId"
      FROM documents
      WHERE origin_family_id = ${targetFamilyId}::uuid
        AND family_id <> ${targetFamilyId}::uuid
        AND created_by_user_id = ${userId}::uuid
        AND (is_deleted = false OR is_deleted IS NULL)
    `;
    for (const document of documents) {
      if (!(await this.soleHousehold(document.familyId, userId))) continue;
      await this.db.document.update({
        where: { id: document.id },
        data: {
          family: { connect: { id: targetFamilyId } },
          owner: { connect: { id: profile.id } },
          visibility: 'PRIVATE',
          isSharedWithFamily: false,
        },
      });
      await this.db.documentShare.deleteMany({ where: { documentId: document.id } });
      restoredIds.push(document.id);
    }
    const notes = await this.db.$queryRaw<{ id: string; familyId: string }[]>`
      SELECT instruction_id::text AS id, family_id::text AS "familyId"
      FROM confidential_instructions
      WHERE origin_family_id = ${targetFamilyId}::uuid
        AND family_id <> ${targetFamilyId}::uuid
        AND created_by_user_id = ${userId}::uuid
        AND is_deleted = false
    `;
    for (const note of notes) {
      if (!(await this.soleHousehold(note.familyId, userId))) continue;
      await this.db.confidentialInstruction.update({
        where: { id: note.id },
        data: { family: { connect: { id: targetFamilyId } }, updatedAt: new Date() },
      });
      restoredIds.push(note.id);
    }
    if (restoredIds.length > 0) {
      await this.db.legacyItemExclusion.updateMany({
        where: { ownerUserId: userId, subjectId: { in: restoredIds } },
        data: { familyId: targetFamilyId },
      });
    }
  }

  async ownedRecordIds(userId: string, currentFamilyId: string, table: 'financial_assets' | 'documents' | 'confidential_instructions', includeDeleted = false): Promise<string[]> {
    const idColumn = table === 'confidential_instructions' ? 'instruction_id' : 'id';
    const deleted = includeDeleted
      ? 'TRUE'
      : table === 'confidential_instructions' ? 'is_deleted = false' : '(is_deleted = false OR is_deleted IS NULL)';
    const rows = await this.db.$queryRawUnsafe<{ id: string }[]>(
      `SELECT a.${idColumn}::text AS id
       FROM ${table} a
       WHERE a.created_by_user_id = $1::uuid
         AND a.family_id <> $2::uuid
         AND ${deleted}`,
      userId,
      currentFamilyId,
    );
    return rows.map((row) => row.id);
  }

  stampOrigin(table: 'financial_assets' | 'documents' | 'confidential_instructions', id: string): Promise<number> {
    const idColumn = table === 'confidential_instructions' ? 'instruction_id' : 'id';
    return this.db.$executeRawUnsafe(
      `UPDATE ${table} SET origin_family_id = family_id WHERE ${idColumn} = $1::uuid AND origin_family_id IS NULL`,
      id,
    );
  }

  private async soleHousehold(familyId: string, userId: string): Promise<boolean> {
    const others = await this.db.familyMembership.count({ where: { familyId, userId: { not: userId } } });
    return others === 0;
  }

  async movePersonalRecords(sourceFamilyId: string, userId: string, targetFamilyId: string, targetMemberId: string, createdOnly = false): Promise<void> {
    await this.db.$executeRaw`
      UPDATE financial_assets
      SET origin_family_id = family_id
      WHERE family_id = ${sourceFamilyId}::uuid
        AND created_by_user_id = ${userId}::uuid
        AND origin_family_id IS NULL
    `;
    await this.db.$executeRaw`
      UPDATE documents
      SET origin_family_id = family_id
      WHERE family_id = ${sourceFamilyId}::uuid
        AND created_by_user_id = ${userId}::uuid
        AND origin_family_id IS NULL
    `;
    await this.db.$executeRaw`
      UPDATE confidential_instructions
      SET origin_family_id = family_id
      WHERE family_id = ${sourceFamilyId}::uuid
        AND created_by_user_id = ${userId}::uuid
        AND origin_family_id IS NULL
    `;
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
            OR: createdOnly
              ? [{ createdByUserId: userId }]
              : [
                  ...(memberIds.length > 0 ? [{ ownerMemberId: { in: memberIds } }] : []),
                  { createdByUserId: userId },
                  { ownerMemberId: null, uploadedById: userId },
                ],
          },
        ],
      },
    });
    const ownedAssets = await this.db.financialAsset.findMany({
      where: {
        familyId: sourceFamilyId,
        ...notDeleted,
        OR: createdOnly
          ? [{ createdByUserId: userId }]
          : [
              ...(memberIds.length > 0 ? [{ ownerMemberId: { in: memberIds } }] : []),
              { createdByUserId: userId },
            ],
      },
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
      const establishedByLeave = await this.db.familyAuditEvent.count({
        where: {
          familyId,
          eventType: 'FamilyLeaveCompleted',
          message: 'You have successfully created your own family.',
        },
      });
      if (establishedByLeave > 0) continue;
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

  async rememberDeparture(input: {
    familyId: string;
    userId: string;
    phoneKey: string;
    previousRole: FamilyRole;
    relationship: string;
    profiles: RestorationProfile[];
  }): Promise<void> {
    const leftAt = new Date();
    await this.db.$executeRaw`
      INSERT INTO membership_restorations (
        family_id, user_id, phone_key, previous_role, relationship, left_at, restore_until, snapshot
      ) VALUES (
        ${input.familyId}::uuid,
        ${input.userId}::uuid,
        ${input.phoneKey},
        ${input.previousRole}::family_role,
        ${input.relationship},
        ${leftAt},
        ${restoreUntilFrom(leftAt)},
        ${JSON.stringify({ profiles: input.profiles })}::jsonb
      )
    `;
  }

  async hadDeparture(familyId: string, userId: string): Promise<boolean> {
    const key = await this.userPhoneKey(userId);
    if (!key) return false;
    const rows = await this.db.$queryRaw<{ id: string }[]>`
      SELECT id::text AS id
      FROM membership_restorations
      WHERE family_id = ${familyId}::uuid AND user_id = ${userId}::uuid AND phone_key = ${key}
      LIMIT 1
    `;
    return rows.length > 0;
  }

  async openRestoration(familyId: string, userId: string): Promise<StoredRestoration | null> {
    const key = await this.userPhoneKey(userId);
    if (!key) return null;
    const rows = await this.db.$queryRaw<StoredRestoration[]>`
      SELECT id::text AS id,
             family_id::text AS "familyId",
             previous_role::text AS "previousRole",
             relationship,
             restore_until AS "restoreUntil",
             snapshot
      FROM membership_restorations
      WHERE family_id = ${familyId}::uuid
        AND user_id = ${userId}::uuid
        AND phone_key = ${key}
        AND consumed_at IS NULL
        AND restore_until > NOW()
      ORDER BY left_at DESC
      LIMIT 1
    `;
    return rows[0] ?? null;
  }

  consumeRestoration(id: string): Promise<unknown> {
    return this.db.$executeRaw`UPDATE membership_restorations SET consumed_at = NOW() WHERE id = ${id}::uuid`;
  }

  async restoreDeparture(row: StoredRestoration, userId: string): Promise<FamilyRole> {
    const snapshot = typeof row.snapshot === 'string'
      ? JSON.parse(row.snapshot) as { profiles?: RestorationProfile[] }
      : row.snapshot;
    const profiles = Array.isArray(snapshot?.profiles) ? snapshot.profiles : [];
    for (const profile of profiles) {
      const data = {
        userId,
        fullName: profile.fullName,
        nickname: profile.nickname,
        mobile: profile.mobile,
        email: profile.email,
        relationship: profile.relationship as FamilyMember['relationship'],
        dateOfBirth: profile.dateOfBirth ? new Date(profile.dateOfBirth) : null,
        photoUrl: profile.photoUrl,
        accessLevel: profile.accessLevel,
        isGuardian: profile.isGuardian,
        isPrimaryFinancialManager: profile.isPrimaryFinancialManager,
        isExecutor: false,
        isEmergencyContact: false,
        linkEnabled: true,
        isDeleted: false,
        updatedAt: new Date(),
      };
      const existing = await this.db.familyMember.findUnique({ where: { id: profile.id } });
      if (existing && existing.familyId === row.familyId) {
        await this.db.familyMember.update({ where: { id: profile.id }, data });
      } else {
        await this.db.familyMember.create({
          data: { ...data, familyId: row.familyId },
        });
      }
    }
    return this.ensureMembership(row.familyId, userId, row.previousRole);
  }

  async joinAsNewProfile(familyId: string, userId: string, role: FamilyRole): Promise<void> {
    const active = await this.db.familyMember.findFirst({ where: { familyId, userId, isDeleted: false } });
    if (active) return;
    const user = await this.db.user.findUnique({ where: { id: userId } });
    if (!user) return;
    await this.db.familyMember.create({
      data: {
        familyId,
        userId,
        fullName: user.fullName.trim(),
        mobile: user.mobile,
        email: user.email,
        relationship: 'OTHER',
        accessLevel: role === 'ADMIN' ? 4 : 0,
        isGuardian: false,
        isExecutor: false,
        isEmergencyContact: false,
        linkEnabled: true,
        isDeleted: false,
      },
    });
  }

  private async userPhoneKey(userId: string): Promise<string | null> {
    const user = await this.db.user.findUnique({ where: { id: userId }, select: { mobile: true } });
    return phoneKey(user?.mobile);
  }

  private async ensureMembership(familyId: string, userId: string, role: FamilyRole): Promise<FamilyRole> {
    const existing = await this.findMembership(familyId, userId);
    if (existing) {
      if (existing.role !== role && !(role === 'OWNER' && existing.role !== 'OWNER')) {
        await this.updateMembershipRole(existing.id, role === 'OWNER' ? existing.role : role);
      }
      return existing.role;
    }
    try {
      const created = await this.createMembership({ familyId, userId, role });
      return created.role;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002' || role !== 'OWNER') throw error;
      const created = await this.createMembership({ familyId, userId, role: 'ADMIN' });
      await this.db.familyMember.updateMany({
        where: { familyId, userId, isDeleted: false },
        data: { accessLevel: 4, updatedAt: new Date() },
      });
      return created.role;
    }
  }
}

const RESTORE_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

export type StoredRestoration = {
  id: string;
  familyId: string;
  previousRole: FamilyRole;
  relationship: string;
  restoreUntil: Date;
  snapshot: { profiles?: RestorationProfile[] } | string;
};

export type RestorationProfile = {
  id: string;
  fullName: string;
  nickname: string | null;
  mobile: string | null;
  email: string | null;
  relationship: string;
  dateOfBirth: string | null;
  photoUrl: string | null;
  accessLevel: number;
  isGuardian: boolean;
  isPrimaryFinancialManager: boolean;
};

export function restoreUntilFrom(leftAt: Date): Date {
  return new Date(leftAt.getTime() + RESTORE_WINDOW_MS);
}

export const familyRepository = new FamilyRepository(prisma);
