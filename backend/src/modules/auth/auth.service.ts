import { Prisma } from '@prisma/client';
import type { User } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { AppError } from '../../utils/app-error.js';
import { MOBILE_MESSAGE, nationalMobile } from '../../utils/phone.js';
import { commitPhotoChange } from '../families/photo-replace.js';
import { assertPhoto, readUserPhoto, writePhoto, type StoredPhoto } from '../families/photo.storage.js';
import type {
  AuthResponse,
  AuthUser,
  DeviceLoginDisableInput,
  DeviceLoginEnableInput,
  DeviceLoginEnableResult,
  DeviceLoginInput,
  EmailChangeInput,
  EmailVerificationResult,
  EmailVerifyInput,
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
import { DeviceLoginReplaceError, type DeviceLoginRepository } from './device-login.repository.js';
import type { RevokedAccessRepository } from './revoked-access.repository.js';
import type { JwtService } from './jwt.service.js';
import type { PasswordResetRepository } from './password-reset.repository.js';
import type { RefreshTokenRepository } from './refresh-token.repository.js';
import { deliverEmail } from './email.delivery.js';
import type { EmailVerificationRepository } from './email-verification.repository.js';
import { deliverPasswordResetCode } from './password-reset.delivery.js';
import { deliverRegisterOtp, registerOtpEnabled } from './register-otp.delivery.js';
import type { RegisterOtpRepository } from './register-otp.repository.js';
import { familyService } from '../families/index.js';
import type { UpdateUserData, UserRepository } from './user.repository.js';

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
    private readonly revokedAccess: RevokedAccessRepository,
    private readonly emailVerifications: EmailVerificationRepository,
  ) {}

  async requestRegisterOtp(input: RegisterOtpInput): Promise<RegisterOtpResult> {
    if (!registerOtpEnabled()) {
      throw new AppError(404, 'Not Found', 'Registration OTP is not enabled');
    }
    if (process.env.NODE_ENV === 'production' && !process.env.RECOVERY_DELIVERY_URL?.trim() && !process.env.REGISTER_OTP_DELIVERY_URL?.trim()) {
      throw new AppError(503, 'Service Unavailable', 'Registration delivery is not configured');
    }
    const email = normalizeEmail(input.email);
    const mobile = normalizeMobile(input.mobile);
    assertRegistration(email, mobile);
    const emailTaken = await this.users.findActiveByEmail(email as string);
    const mobileTaken = await this.users.findActiveByMobile(mobile as string);
    if (emailTaken || mobileTaken) {
      return {
        message: 'Enter the 6-digit code sent to your email or mobile.',
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      };
    }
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
    if (process.env.FAMILYOS_TEST_DB === '1' && process.env.NODE_ENV !== 'production') {
      result.otp = issued.code;
    }
    return result;
  }

  async register(input: RegisterInput): Promise<AuthResponse> {
    const email = normalizeEmail(input.email);
    const mobile = normalizeMobile(input.mobile);
    assertRegistration(email, mobile);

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
    const passwordHash = user?.passwordHash ?? (await this.placeholderHash());
    const matches = await bcrypt.compare(input.password, passwordHash);
    if (!user?.passwordHash || !matches) {
      throw new AppError(401, 'Unauthorized', 'Invalid email, mobile, or password');
    }
    await familyService.prepareHousehold(user.id);
    return this.tokensFor(user);
  }

  async refresh(input: RefreshInput): Promise<AuthResponse> {
    if (!input.refreshToken) {
      throw new AppError(401, 'Unauthorized', 'Invalid refresh token');
    }
    let verified: { userId: string; sessionEpoch: number };
    try {
      verified = this.jwt.verifyRefreshToken(input.refreshToken);
    } catch {
      throw new AppError(401, 'Unauthorized', 'Invalid refresh token');
    }

    const user = await this.users.findActiveById(verified.userId);
    const consumed = user ? await this.refreshTokens.revokeActive(user.id, input.refreshToken) : false;
    if (!user || !consumed || user.sessionEpoch !== verified.sessionEpoch) {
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
    const verifiedEmail = Boolean(email && user.email === email && user.emailVerifiedAt);
    const mobileChannel = Boolean(!email && user.mobile);
    if ((verifiedEmail || mobileChannel) && !(await this.passwordResets.recentlyIssued(user.id))) {
      const issued = await this.passwordResets.issue(user.id);
      await deliverPasswordResetCode(
        verifiedEmail ? { email: user.email, mobile: null } : { email: null, mobile: user.mobile },
        issued.code,
      );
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
    const trustedEmail = Boolean(email && user?.emailVerifiedAt);
    const trustedMobile = Boolean(!email && user?.mobile);
    const accepted = user && (trustedEmail || trustedMobile)
      ? await this.passwordResets.consume(user.id, input.code)
      : false;
    if (!user || !accepted) {
      throw new AppError(400, 'Bad Request', 'Reset code is invalid or expired');
    }
    const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
    await this.users.setPassword(user.id, passwordHash);
    await this.invalidateSessions(user.id);
    await this.deviceLogins.revokeAllForUser(user.id);
  }

  async logout(
    userId: string,
    accessTokenId: string,
    accessExpiresAt: Date,
    refreshToken?: string,
    deviceToken?: string,
  ): Promise<void> {
    await this.revokedAccess.revoke(accessTokenId, userId, accessExpiresAt);
    if (refreshToken) await this.refreshTokens.revokeActive(userId, refreshToken);
    if (deviceToken) await this.deviceLogins.revokeToken(userId, deviceToken);
  }

  async enableDeviceLogin(userId: string, input: DeviceLoginEnableInput = {}): Promise<DeviceLoginEnableResult> {
    const user = await this.users.findActiveById(userId);
    if (!user) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }
    try {
      const issued = await this.deviceLogins.issue(user.id, {
        previousToken: input.previousDeviceToken,
        enrollmentSecret: input.enrollmentSecret,
      });
      return {
        deviceToken: issued.token,
        enrollmentSecret: issued.enrollmentSecret,
        expiresAt: issued.expiresAt.toISOString(),
      };
    } catch (error) {
      if (error instanceof DeviceLoginReplaceError) {
        throw new AppError(401, 'Unauthorized', 'Biometric sign-in is no longer valid. Sign in with your password.');
      }
      throw error;
    }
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

  async disableDeviceLogin(userId: string, input: DeviceLoginDisableInput = {}): Promise<void> {
    if (input.allDevices || (!input.deviceToken && !input.enrollmentSecret)) {
      await this.deviceLogins.revokeAllForUser(userId);
      return;
    }
    const revoked = await this.deviceLogins.revokeEnrollment(userId, {
      previousToken: input.deviceToken,
      enrollmentSecret: input.enrollmentSecret,
    });
    if (!revoked) {
      throw new AppError(401, 'Unauthorized', 'Biometric sign-in is no longer valid. Sign in with your password.');
    }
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

    const data: UpdateUserData = {};
    if (input.fullName !== undefined) {
      data.fullName = input.fullName.trim();
    }
    if (input.email !== undefined) {
      const email = normalizeEmail(input.email);
      if (!email && !existing.mobile) {
        throw new AppError(400, 'Bad Request', 'Keep an email so you can sign in');
      }
      if (email !== existing.email) {
        await this.assertPassword(existing, input.password);
      }
      data.email = email;
    }

    try {
      const emailChanged = input.email !== undefined && normalizeEmail(input.email) !== existing.email;
      const user = await this.users.update(userId, {
        ...data,
        ...(emailChanged ? { emailVerifiedAt: null } : {}),
      });
      if (emailChanged && user.email) {
        await this.issueEmailVerification(user.id, user.email);
      }
      return toAuthUser(user);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(409, 'Conflict', 'That email is already registered');
      }
      throw error;
    }
  }

  async requestEmailVerification(userId: string): Promise<EmailVerificationResult> {
    const user = await this.users.findActiveById(userId);
    if (!user) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }
    if (!user.email) {
      throw new AppError(400, 'Bad Request', 'Add an email address first');
    }
    if (user.emailVerifiedAt) {
      return {
        message: 'This email is already verified.',
        expiresAt: user.emailVerifiedAt.toISOString(),
        delivered: true,
      };
    }
    return this.issueEmailVerification(user.id, user.email);
  }

  async verifyEmail(userId: string, input: EmailVerifyInput): Promise<AuthUser> {
    const user = await this.users.findActiveById(userId);
    if (!user) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }
    if (!user.email) {
      throw new AppError(400, 'Bad Request', 'Add an email address first');
    }
    if (user.emailVerifiedAt) {
      return toAuthUser(user);
    }
    const accepted = await this.emailVerifications.consume(user.id, user.email, input.code);
    if (!accepted) {
      throw new AppError(400, 'Bad Request', 'Verification code is invalid or expired');
    }
    const verified = await this.users.update(user.id, { emailVerifiedAt: new Date() });
    return toAuthUser(verified);
  }

  async changeEmail(userId: string, input: EmailChangeInput): Promise<AuthUser> {
    return this.updateCurrentUser(userId, { email: input.email, password: input.password });
  }

  async setPhoto(userId: string, bytes: Buffer, mimeType: string): Promise<AuthUser> {
    assertPhoto({ mimetype: mimeType, size: bytes.length });
    const existing = await this.users.findActiveById(userId);
    if (!existing) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }
    const photoUrl = await writePhoto(`users/${userId}`, mimeType, bytes);
    const user = await commitPhotoChange({
      previous: existing.photoUrl,
      next: photoUrl,
      commit: (previous, next) => this.users.replacePhotoUrl(userId, previous, next),
    });
    return toAuthUser(user);
  }

  async deletePhoto(userId: string): Promise<void> {
    const existing = await this.users.findActiveById(userId);
    if (!existing) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }
    if (!existing.photoUrl) return;
    await commitPhotoChange({
      previous: existing.photoUrl,
      next: null,
      commit: (previous, next) => this.users.replacePhotoUrl(userId, previous, next),
    });
  }

  async openPhoto(userId: string): Promise<StoredPhoto> {
    const existing = await this.users.findActiveById(userId);
    if (!existing) {
      throw new AppError(401, 'Unauthorized', 'Invalid token');
    }
    const photo = await readUserPhoto(userId, existing.photoUrl);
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
    await this.users.update(userId, { isDeleted: true, email: null, emailVerifiedAt: null, mobile: null });
    await this.deviceLogins.revokeAllForUser(userId);
    await this.invalidateSessions(userId);
    void accessTokenId;
  }

  private async invalidateSessions(userId: string): Promise<void> {
    await this.refreshTokens.revokeAllForUser(userId);
    await this.users.bumpSessionEpoch(userId);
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
      if (user.email) {
        await this.issueEmailVerification(user.id, user.email);
      }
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
    const refresh = this.jwt.generateRefreshToken(user.id, user.sessionEpoch);
    await this.refreshTokens.create(user.id, refresh.token, refresh.expiresAt);
    return {
      accessToken: this.jwt.generateAccessToken(user.id, user.sessionEpoch),
      refreshToken: refresh.token,
      user: toAuthUser(user),
    };
  }

  private placeholderHash(): Promise<string> {
    this.dummyHash ??= bcrypt.hash('not-a-user', BCRYPT_ROUNDS);
    return this.dummyHash;
  }

  private async assertPassword(user: User, password: string | undefined): Promise<void> {
    if (!password) {
      throw new AppError(400, 'Bad Request', 'Enter your password to change this email');
    }
    const matches = user.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false;
    if (!matches) {
      throw new AppError(401, 'Unauthorized', 'Password is incorrect');
    }
  }

  private async issueEmailVerification(userId: string, email: string): Promise<EmailVerificationResult> {
    const message = 'We sent a verification code to your email address.';
    if (await this.emailVerifications.recentlyIssued(userId, email)) {
      return {
        message,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        delivered: true,
      };
    }
    const issued = await this.emailVerifications.issue(userId, email);
    const delivery = await deliverEmail({ purpose: 'email-verification', destination: email, code: issued.code });
    await this.emailVerifications.recordDelivery(issued.id, delivery.status);
    const result: EmailVerificationResult = {
      message: delivery.delivered ? message : 'We could not send the verification email. Try again in a moment.',
      expiresAt: issued.expiresAt.toISOString(),
      delivered: delivery.delivered,
    };
    if (process.env.FAMILYOS_TEST_DB === '1' && process.env.NODE_ENV !== 'production' && delivery.delivered) {
      result.otp = issued.code;
    }
    return result;
  }
}

function toAuthUser(user: User): AuthUser {
  return {
    id: user.id,
    email: user.email,
    emailVerifiedAt: user.emailVerifiedAt?.toISOString() ?? null,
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

function assertRegistration(email: string | null, mobile: string | null): void {
  if (!email || !mobile) {
    throw new AppError(400, 'Bad Request', 'Email and mobile are required');
  }
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
