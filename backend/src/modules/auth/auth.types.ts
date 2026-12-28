export type RegisterInput = {
  email?: string | null;
  mobile?: string | null;
  fullName: string;
  password: string;
  otp?: string;
};

export type RegisterOtpInput = {
  email?: string | null;
  mobile?: string | null;
  fullName: string;
  password: string;
};

export type RegisterOtpResult = {
  message: string;
  expiresAt: string;
  otp?: string;
};

export type DeviceLoginInput = {
  deviceToken: string;
};

export type DeviceLoginEnableInput = {
  previousDeviceToken?: string;
  enrollmentSecret?: string;
};

export type DeviceLoginDisableInput = {
  deviceToken?: string;
  enrollmentSecret?: string;
  allDevices?: boolean;
};

export type DeviceLoginEnableResult = {
  deviceToken: string;
  enrollmentSecret: string;
  expiresAt: string;
};

export type LoginInput = {
  email?: string | null;
  mobile?: string | null;
  password: string;
};

export type RefreshInput = {
  refreshToken?: string;
};

export type ForgotPasswordInput = {
  email?: string | null;
  mobile?: string | null;
};

export type ResetPasswordInput = {
  email?: string | null;
  mobile?: string | null;
  code: string;
  password: string;
};

export type ForgotPasswordResult = {
  message: string;
};

export type UpdateUserInput = {
  email?: string | null;
  fullName?: string;
  password?: string;
};

export type EmailVerifyInput = {
  code: string;
};

export type EmailChangeInput = {
  email: string;
  password: string;
};

export type EmailVerificationResult = {
  message: string;
  expiresAt: string;
  delivered: boolean;
  otp?: string;
};

export type AuthUser = {
  id: string;
  email: string | null;
  emailVerifiedAt: string | null;
  mobile: string | null;
  fullName: string;
  photoUrl: string | null;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AuthResponse = {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
};
