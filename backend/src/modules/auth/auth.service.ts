import { Prisma } from '@prisma/client';
import type { User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { AppError } from '../../utils/app-error.js';
import { MOBILE_MESSAGE, nationalMobile } from '../../utils/phone.js';
import { assertPhoto, readPhoto, writePhoto, type StoredPhoto } from '../families/photo.storage.js';
import type {
  AuthResponse,
  AuthUser,
  DeviceLoginEnableResult,
  DeviceLoginInput,
  ForgotPasswordInput,
  ForgotPasswordResult,
  LoginInput,
  RefreshInput,
  RegisterInput,
  RegisterOtpInput,
  RegisterOtpResult,
  ResetPasswordInput,
  UpdateUserInput,
} from './auth.types.js';
import type { DeviceLoginRepository } from './device-login.repository.js';
import type { JwtService } from './jwt.service.js';
import type { PasswordResetRepository } from './password-reset.repository.js';
import type { RefreshTokenRepository } from './refresh-token.repository.js';
import { deliverPasswordResetCode } from './password-reset.delivery.js';
import { deliverRegisterOtp, registerOtpEnabled } from './register-otp.delivery.js';
import type { RegisterOtpRepository } from './register-otp.repository.js';
import { familyService } from '../families/index.js';
import type { UserRepository } from './user.repository.js';

const BCRYPT_ROUNDS = 12;

export class AuthService {
  private dummyHash: Promise<string> | undefined;

  constructor(
    private readonly users: UserRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly passwordResets: PasswordResetRepository,
    private readonly jwt: JwtService,
    private readonly registerOtps: RegisterOtpRepository,
    private readonly deviceLogins: DeviceLoginRepository,
  ) {}

  async requestRegisterOtp(input: RegisterOtpInput): Promise<RegisterOtpResult> {
    if (!registerOtpEnabled()) {
      throw new AppError(404, 'Not Found', 'Registration OTP is not enabled');
    }
    const email = normalizeEmail(input.email);
    const mobile = normalizeMobile(input.mobile);
    assertIdentifier(email, mobile);
    await this.assertAvailable(email, mobile);
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    const issued = await this.registerOtps.issue({
      email,
      mobile,
      fullName: input.fullName.trim(),
      passwordHash,
    });
    await deliverRegisterOtp({ email, mobile }, issued.code);
    const result: RegisterOtpResult = {
      message: 'Enter the 6-digit code sent to your email or mobile.',
      expiresAt: issued.expiresAt.toISOString(),
    };
    // Returning the code outside production lets registration be tested before a messaging plan exists.
    if (process.env.NODE_ENV !== 'production') {
      result.otp = issued.code;
    }
    return result;
  }

  async register(input: RegisterInput): Promise<AuthResponse> {
    const email = normalizeEmail(input.email);
    const mobile = normalizeMobile(input.mobile);
    assertIdentifier(email, mobile);

    // Registration OTP stays off until REGISTER_OTP_ENABLED=true and the register-screen OTP block is uncommented.
    if (registerOtpEnabled()) {
      if (!input.otp) {
        throw new AppError(400, 'Bad Request', 'Enter the 6-digit registration code');
      }
      const pending = await this.registerOtps.consume({ email, mobile }, input.otp);
      if (!pending) {
        throw new AppError(400, 'Bad Request', 'Registration code is invalid or expired');
      }
      return this.createRegisteredUser(pending.email, pending.mobile, pending.fullName, pending.passwordHash);
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    return this.createRegisteredUser(email, mobile, input.fullName.trim(), passwordHash);
  }

  async login(input: LoginInput): Promise<AuthResponse> {
    const email = normalizeEmail(input.email);
    const mobile = normalizeMobile(input.mobile);
    assertIdentifier(email, mobile);

    const user = email ? await this.users.findActiveByEmail(email) : await this.users.findActiveByMobile(mobile as string);
    if (!user) {
      const deleted = email ? await this.users.findDeletedByEmail(email) : await this.users.findDeletedByMobile(mobile as string);
      if (deleted) {
        throw new AppError(401, 'Unauthorized', 'This account was deleted. Register again with the same mobile number.');
      }
    }
    const passwordHash = user?.passwordHash ?? (await this.placeholderHash());
    const matches = await bcrypt.compare(input.password, passwordHash);
    if (!user?.passwordHash || !matches) {
      throw new AppError(401, 'Unauthorized', 'Invalid email, mobile, or password');
    }
    await familyService.prepareHousehold(user.id);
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
    const consumed = user ? await this.refreshTokens.revokeActive(user.id, input.refreshToken) : false;
    if (!user || !consumed) {
      throw new AppError(401, 'Unauthorized', 'Invalid refresh token');
    }
    return this.tokensFor(user);
  }

  async forgotPassword(input: ForgotPasswordInput): Promise<ForgotPasswordResult> {
    const email = normalizeEmail(input.email);
    const mobile = normalizeMobile(input.mobile);
    assertIdentifier(email, mobile);
    const user = email
      ? await this.users.findActiveByEmail(email)
      : await this.users.findActiveByMobile(mobile as string);
    const message = 'If an account exists for that email or mobile, enter the reset code to continue.';
    if (!user) {
      return { message };
    }
    if (!(await this.passwordResets.recentlyIssued(user.id))) {
      const issued = await this.passwordResets.issue(user.id);
      await deliverPasswordResetCode({ email: user.email, mobile: user.mobile }, issued.code);
    }
    return { message };
  }

  async resetPassword(input: ResetPasswordInput): Promise<void> {
    const email = normalizeEmail(input.email);
    const mobile = normalizeMobile(input.mobile);
    assertIdentifier(email, mobile);
    const user = email
      ? await this.users.findActiveByEmail(email)
      : await this.users.findActiveByMobile(mobile as string);
    const accepted = user ? await this.passwordResets.consume(user.id, input.code) : false;
    if (!user || !accepted) {
      throw new AppError(400, 'Bad Request', 'Reset code is invalid or expired');
    }
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    await this.users.setPassword(user.id, passwordHash);
    await this.refreshTokens.revokeAllForUser(user.id);
    await this.deviceLogins.revokeAllForUser(user.id);
  }

  async logout(userId: string, accessTokenId: string): Promise<void> {
    await this.refreshTokens.revokeAllForUser(userId);
    this.jwt.revokeAccessToken(accessTokenId);
  }

  async enableDeviceLogin(userId: string): Promise<DeviceLoginEnableResult> {
    const user = await this.users.findActiveById(userId);
    if (!user) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }
    const issued = await this.deviceLogins.issue(user.id);
    return { deviceToken: issued.token, expiresAt: issued.expiresAt.toISOString() };
  }

  async deviceLogin(input: DeviceLoginInput): Promise<AuthResponse> {
    const userId = await this.deviceLogins.consume(input.deviceToken);
    const user = userId ? await this.users.findActiveById(userId) : null;
    if (!user) {
      throw new AppError(401, 'Unauthorized', 'Biometric sign-in is no longer valid. Sign in with your password.');
    }
    await familyService.prepareHousehold(user.id);
    return this.tokensFor(user);
  }

  async disableDeviceLogin(userId: string): Promise<void> {
    await this.deviceLogins.revokeAllForUser(userId);
  }

  async currentUser(userId: string): Promise<AuthUser> {
    const user = await this.users.findActiveById(userId);
    if (!user) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }
    return toAuthUser(user);
  }

  async updateCurrentUser(userId: string, input: UpdateUserInput): Promise<AuthUser> {
    const existing = await this.users.findActiveById(userId);
    if (!existing) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }

    const data: UpdateUserInput = {};
    if (input.fullName !== undefined) {
      data.fullName = input.fullName.trim();
    }
    if (input.email !== undefined) {
      data.email = normalizeEmail(input.email);
    }

    try {
      const user = await this.users.update(userId, data);
      return toAuthUser(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(409, 'Conflict', 'That email is already registered');
      }
      throw error;
    }
  }

  async setPhoto(userId: string, bytes: Buffer, mimeType: string): Promise<AuthUser> {
    assertPhoto({ mimetype: mimeType, size: bytes.length });
    const existing = await this.users.findActiveById(userId);
    if (!existing) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }
    const photoUrl = await writePhoto(`users/${userId}`, mimeType, bytes);
    const user = await this.users.update(userId, { photoUrl });
    return toAuthUser(user);
  }

  async openPhoto(userId: string): Promise<StoredPhoto> {
    const existing = await this.users.findActiveById(userId);
    if (!existing) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }
    const photo = existing.photoUrl ? await readPhoto(existing.photoUrl) : null;
    if (!photo) {
      throw new AppError(404, 'Not Found', 'Profile photo not found');
    }
    return photo;
  }

  async deleteCurrentUser(userId: string, accessTokenId: string): Promise<void> {
    const existing = await this.users.findActiveById(userId);
    if (!existing) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }
    await this.users.update(userId, { isDeleted: true, email: null, mobile: null });
    await this.deviceLogins.revokeAllForUser(userId);
    await this.logout(userId, accessTokenId);
  }

  private async createRegisteredUser(
    email: string | null,
    mobile: string | null,
    fullName: string,
    passwordHash: string,
  ): Promise<AuthResponse> {
    await this.users.releaseDeletedContact(email, mobile);
    try {
      const user = await this.users.create({
        email,
        mobile,
        fullName,
        passwordHash,
      });
      await familyService.prepareHousehold(user.id);
      return await this.tokensFor(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(409, 'Conflict', 'Email or mobile is already registered');
      }
      throw error;
    }
  }

  private async assertAvailable(email: string | null, mobile: string | null): Promise<void> {
    const existing = email ? await this.users.findActiveByEmail(email) : await this.users.findActiveByMobile(mobile as string);
    if (existing) {
      throw new AppError(409, 'Conflict', 'Email or mobile is already registered');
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
    photoUrl: user.photoUrl,
    isDeleted: user.isDeleted,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

function normalizeEmail(email: string | null | undefined): string | null {
  const trimmed = email?.trim().toLowerCase();
  return trimmed ? trimmed : null;
}

function normalizeMobile(mobile: string | null | undefined): string | null {
  if (!mobile?.trim()) return null;
  const national = nationalMobile(mobile);
  if (!national) throw new AppError(400, 'Bad Request', MOBILE_MESSAGE);
  return national;
}

function assertIdentifier(email: string | null, mobile: string | null): void {
  if (!email && !mobile) {
    throw new AppError(400, 'Bad Request', 'Email or mobile is required');
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
