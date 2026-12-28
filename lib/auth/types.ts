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

export type EmailVerificationResponse = {
  message: string;
  expiresAt: string;
  delivered: boolean;
  otp?: string;
};

export type AuthResponse = {
  accessToken: string;
  refreshToken?: string;
  user: AuthUser;
};

export type ForgotPasswordResponse = {
  message: string;
};

export type RegisterOtpResponse = {
  message: string;
  expiresAt: string;
  otp?: string;
};

export type DeviceLoginEnableResponse = {
  deviceToken: string;
  enrollmentSecret: string;
  expiresAt: string;
};
