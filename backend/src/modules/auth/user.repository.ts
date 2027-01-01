import type { Prisma, PrismaClient, User } from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { phoneKey } from '../../utils/phone.js';

const activeUser = { isDeleted: false } satisfies Prisma.UserWhereInput;

export type CreateUserData = {
  email: string | null;
  mobile: string | null;
  fullName: string;
  passwordHash: string;
};

export type UpdateUserData = {
  email?: string | null;
  emailVerifiedAt?: Date | null;
  mobile?: string | null;
  fullName?: string;
  photoUrl?: string | null;
  isDeleted?: boolean;
};

export class UserRepository {
  constructor(private readonly db: PrismaClient) {}

  findActiveById(id: string): Promise<User | null> {
    return this.db.user.findFirst({ where: { id, ...activeUser } });
  }

  findActiveByEmail(email: string): Promise<User | null> {
    return this.db.user.findFirst({ where: { email, ...activeUser } });
  }

  findActiveByMobile(mobile: string): Promise<User | null> {
    return this.findByPhone(mobile, false);
  }

  findDeletedByMobile(mobile: string): Promise<User | null> {
    return this.findByPhone(mobile, true);
  }

  findDeletedByEmail(email: string): Promise<User | null> {
    return this.db.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, isDeleted: true } });
  }

  async releaseDeletedContact(email: string | null, mobile: string | null): Promise<void> {
    if (email) {
      await this.db.user.updateMany({
        where: { email: { equals: email, mode: 'insensitive' }, isDeleted: true },
        data: { email: null, updatedAt: new Date() },
      });
    }
    const key = phoneKey(mobile);
    if (!key) return;
    const deleted = await this.db.user.findMany({
      where: { isDeleted: true, mobile: { not: null } },
      select: { id: true, mobile: true },
    });
    const ids = deleted.filter((user) => phoneKey(user.mobile) === key).map((user) => user.id);
    if (ids.length === 0) return;
    await this.db.user.updateMany({
      where: { id: { in: ids } },
      data: { mobile: null, updatedAt: new Date() },
    });
  }

  private async findByPhone(mobile: string, deleted: boolean): Promise<User | null> {
    const key = phoneKey(mobile);
    if (!key) return null;
    const exact = await this.db.user.findFirst({ where: { mobile, isDeleted: deleted } });
    if (exact) return exact;
    const users = await this.db.user.findMany({ where: { isDeleted: deleted, mobile: { not: null } } });
    return users.find((user) => phoneKey(user.mobile) === key) ?? null;
  }

  findActiveAccounts(): Promise<Pick<User, 'id' | 'fullName' | 'mobile'>[]> {
    return this.db.user.findMany({
      where: activeUser,
      select: { id: true, fullName: true, mobile: true },
    });
  }

  create(data: CreateUserData): Promise<User> {
    return this.db.user.create({ data: { ...data, isDeleted: false } });
  }

  update(id: string, data: UpdateUserData): Promise<User> {
    return this.db.user.update({
      where: { id },
      data: { ...data, updatedAt: new Date() },
    });
  }

  async replacePhotoUrl(id: string, previous: string | null, next: string | null): Promise<User | null> {
    const result = await this.db.user.updateMany({
      where: { id, photoUrl: previous, isDeleted: false },
      data: { photoUrl: next, updatedAt: new Date() },
    });
    if (result.count !== 1) return null;
    return this.findActiveById(id);
  }

  setPassword(id: string, passwordHash: string): Promise<User> {
    return this.db.user.update({
      where: { id },
      data: { passwordHash, updatedAt: new Date() },
    });
  }

  bumpSessionEpoch(id: string): Promise<User> {
    return this.db.user.update({
      where: { id },
      data: { sessionEpoch: { increment: 1 }, updatedAt: new Date() },
    });
  }
}

export const userRepository = new UserRepository(prisma);
