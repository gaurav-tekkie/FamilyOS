import { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import type { User } from '@prisma/client';
import type { AuthResponse, AuthUser, LoginInput, RefreshInput, RegisterInput, UpdateUserInput } from '../dto/auth.dto.js';
import { AppError } from '../exception/app-error.js';
import { RefreshTokenRepository } from '../repository/refresh-token.repository.js';
import { UserRepository } from '../repository/user.repository.js';
import { JwtService } from '../security/jwt.service.js';

const BCRYPT_ROUNDS = 12;

export class AuthService {
  private dummyHash: Promise<string> | undefined;

  constructor(
    private readonly users: UserRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly jwt: JwtService,
  ) {}

  async register(input: RegisterInput): Promise<AuthResponse> {
    const email = normalizeEmail(input.email);
    const mobile = normalizeMobile(input.mobile);
    assertIdentifier(email, mobile);

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    try {
      const user = await this.users.create({
        email,
        mobile,
        fullName: input.fullName.trim(),
        passwordHash,
      });
      return await this.tokensFor(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(409, 'Conflict', 'Email or mobile is already registered');
      }
      throw error;
    }
  }

  async login(input: LoginInput): Promise<AuthResponse> {
    const email = normalizeEmail(input.email);
    const mobile = normalizeMobile(input.mobile);
    assertIdentifier(email, mobile);

    const user = email
      ? await this.users.findActiveByEmail(email)
      : await this.users.findActiveByMobile(mobile as string);
    const passwordHash = user?.passwordHash ?? (await this.placeholderHash());
    const matches = await bcrypt.compare(input.password, passwordHash);
    if (!user?.passwordHash || !matches) {
      throw new AppError(401, 'Unauthorized', 'Invalid email, mobile, or password');
    }
    return this.tokensFor(user);
  }

  async refresh(input: RefreshInput): Promise<AuthResponse> {
    let userId: string;
    try {
      userId = this.jwt.verifyRefreshToken(input.refreshToken).userId;
    } catch {
      throw new AppError(401, 'Unauthorized', 'Invalid refresh token');
    }

    const user = await this.users.findActiveById(userId);
    const consumed = user
      ? await this.refreshTokens.revokeActive(user.id, input.refreshToken)
      : false;
    if (!user || !consumed) {
      throw new AppError(401, 'Unauthorized', 'Invalid refresh token');
    }
    return this.tokensFor(user);
  }

  async logout(userId: string, accessTokenId: string): Promise<void> {
    await this.refreshTokens.revokeAllForUser(userId);
    this.jwt.revokeAccessToken(accessTokenId);
  }

  async currentUser(userId: string): Promise<AuthUser> {
    const user = await this.users.findActiveById(userId);
    if (!user) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }
    return toAuthUser(user);
  }

  async updateCurrentUser(userId: string, input: UpdateUserInput): Promise<AuthUser> {
    const data: UpdateUserInput = {};
    if (input.fullName !== undefined) {
      data.fullName = input.fullName.trim();
    }
    if (input.email !== undefined) {
      data.email = normalizeEmail(input.email);
    }
    if (input.mobile !== undefined) {
      data.mobile = normalizeMobile(input.mobile);
    }

    try {
      const user = await this.users.update(userId, data);
      return toAuthUser(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(409, 'Conflict', 'Email or mobile is already registered');
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new AppError(401, 'Unauthorized', 'Invalid token');
      }
      throw error;
    }
  }

  private async tokensFor(user: User): Promise<AuthResponse> {
    const refresh = this.jwt.generateRefreshToken(user.id);
    await this.refreshTokens.create(user.id, refresh.token, refresh.expiresAt);
    return {
      accessToken: this.jwt.generateAccessToken(user.id),
      refreshToken: refresh.token,
      user: toAuthUser(user),
    };
  }

  private placeholderHash(): Promise<string> {
    this.dummyHash ??= bcrypt.hash('not-a-user', BCRYPT_ROUNDS);
    return this.dummyHash;
  }
}

function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    email: user.email,
    mobile: user.mobile,
    fullName: user.fullName,
    isDeleted: user.isDeleted ?? false,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function normalizeEmail(email: string | null | undefined): string | null {
  const trimmed = email?.trim().toLowerCase();
  return trimmed ? trimmed : null;
}

function normalizeMobile(mobile: string | null | undefined): string | null {
  const trimmed = mobile?.trim();
  return trimmed ? trimmed : null;
}

function assertIdentifier(email: string | null, mobile: string | null): void {
  if (!email && !mobile) {
    throw new AppError(400, 'Bad Request', 'Email or mobile is required');
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
