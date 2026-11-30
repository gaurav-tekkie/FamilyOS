import { api } from '@/lib/api/client';
import type { AuthResponse, AuthUser, ForgotPasswordResponse } from '@/lib/auth/types';

export type Identifier = {
  email?: string;
  mobile?: string;
};

export function register(input: Identifier & { fullName: string; password: string }): Promise<AuthResponse> {
  return api<AuthResponse>('/auth/register', { method: 'POST', body: input, auth: false });
}

export function login(input: Identifier & { password: string }): Promise<AuthResponse> {
  return api<AuthResponse>('/auth/login', { method: 'POST', body: input, auth: false });
}

export function logout(): Promise<void> {
  return api<void>('/auth/logout', { method: 'POST', retry: false });
}

export function forgotPassword(input: Identifier): Promise<ForgotPasswordResponse> {
  return api<ForgotPasswordResponse>('/auth/forgot-password', { method: 'POST', body: input, auth: false });
}

export function resetPassword(token: string, password: string): Promise<void> {
  return api<void>('/auth/reset-password', { method: 'POST', body: { token, password }, auth: false });
}

export function currentUser(): Promise<AuthUser> {
  return api<AuthUser>('/auth/me');
}

export function updateProfile(input: {
  fullName?: string;
  email?: string | null;
}): Promise<AuthUser> {
  return api<AuthUser>('/auth/me', { method: 'PATCH', body: input });
}

export function deleteAccount(): Promise<void> {
  return api<void>('/auth/me', { method: 'DELETE', retry: false });
}
