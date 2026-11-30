export type RegisterInput = {
  email?: string | null;
  mobile?: string | null;
  fullName: string;
  password: string;
};

export type LoginInput = {
  email?: string | null;
  mobile?: string | null;
  password: string;
};

export type RefreshInput = {
  refreshToken: string;
};

export type UpdateUserInput = {
  email?: string | null;
  mobile?: string | null;
  fullName?: string;
};

export type AuthUser = {
  id: string;
  email: string | null;
  mobile: string | null;
  fullName: string;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AuthResponse = {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
};
