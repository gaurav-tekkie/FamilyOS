import type { Prisma, PrismaClient, User } from '@prisma/client';
import { prisma } from '../../config/prisma.js';

const activeUser = { isDeleted: false } satisfies Prisma.UserWhereInput;

export type CreateUserData = {
  email: string | null;
  mobile: string | null;
  fullName: string;
  passwordHash: string;
};

export type UpdateUserData = {
  email?: string | null;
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
    return this.db.user.findFirst({ where: { mobile, ...activeUser } });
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

  setPassword(id: string, passwordHash: string): Promise<User> {
    return this.db.user.update({
      where: { id },
      data: { passwordHash, updatedAt: new Date() },
    });
  }
}

export const userRepository = new UserRepository(prisma);
