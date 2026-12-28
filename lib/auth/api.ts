import { api } from '@/lib/api/client';
import type { AuthResponse, AuthUser, DeviceLoginEnableResponse, EmailVerificationResponse, ForgotPasswordResponse, RegisterOtpResponse } from '@/lib/auth/types';

export type Identifier = {
  email?: string;
  mobile?: string;
};

export function register(input: Identifier & { fullName: string; password: string; otp?: string }): Promise<AuthResponse> {
  return api<AuthResponse>('/auth/register', { method: 'POST', body: input, auth: false });
}

// Registration OTP client calls are ready. Leave them unused until the register-screen OTP block is uncommented.
export function requestRegisterOtp(input: Identifier & { fullName: string; password: string }): Promise<RegisterOtpResponse> {
  return api<RegisterOtpResponse>('/auth/register/otp', { method: 'POST', body: input, auth: false });
}

export function login(input: Identifier & { password: string }): Promise<AuthResponse> {
  return api<AuthResponse>('/auth/login', { method: 'POST', body: input, auth: false });
}

export function enableDeviceLogin(input: { previousDeviceToken?: string; enrollmentSecret?: string } = {}): Promise<DeviceLoginEnableResponse> {
  return api<DeviceLoginEnableResponse>('/auth/device-login/enable', {
    method: 'POST',
    body: input,
  });
}

export function deviceLogin(deviceToken: string): Promise<AuthResponse> {
  return api<AuthResponse>('/auth/device-login', { method: 'POST', body: { deviceToken }, auth: false });
}

export function disableDeviceLogin(input: { deviceToken?: string; enrollmentSecret?: string; allDevices?: boolean } = {}): Promise<void> {
  return api<void>('/auth/device-login/disable', { method: 'POST', body: input, retry: false });
}

export function logout(input: { refreshToken?: string; deviceToken?: string } = {}): Promise<void> {
  return api<void>('/auth/logout', { method: 'POST', body: input, retry: false });
}

export function forgotPassword(input: Identifier): Promise<ForgotPasswordResponse> {
  return api<ForgotPasswordResponse>('/auth/forgot-password', { method: 'POST', body: input, auth: false });
}

export function resetPassword(input: Identifier & { code: string; password: string }): Promise<void> {
  return api<void>('/auth/reset-password', { method: 'POST', body: input, auth: false });
}

export function currentUser(): Promise<AuthUser> {
  return api<AuthUser>('/auth/me');
}

export function updateProfile(input: {
  fullName?: string;
  email?: string | null;
  password?: string;
}): Promise<AuthUser> {
  return api<AuthUser>('/auth/me', { method: 'PATCH', body: input });
}

export function resendEmailVerification(): Promise<EmailVerificationResponse> {
  return api<EmailVerificationResponse>('/auth/email/resend', { method: 'POST' });
}

export function verifyEmail(code: string): Promise<AuthUser> {
  return api<AuthUser>('/auth/email/verify', { method: 'POST', body: { code } });
}

export function changeEmail(input: { email: string; password: string }): Promise<AuthUser> {
  return api<AuthUser>('/auth/email/change', { method: 'POST', body: input });
}

export function deleteAccount(): Promise<void> {
  return api<void>('/auth/me', { method: 'DELETE', retry: false });
}
