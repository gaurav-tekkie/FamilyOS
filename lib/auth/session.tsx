import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { ApiError, refreshAccessToken } from '@/lib/api/client';
import * as authApi from '@/lib/auth/api';
import { clearSession, readSession, writeSession } from '@/lib/auth/storage';
import type { AuthResponse, AuthUser } from '@/lib/auth/types';

type AuthStatus = 'loading' | 'signedIn' | 'signedOut';

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  signIn: (response: AuthResponse) => Promise<void>;
  signOut: () => Promise<void>;
  replaceUser: (user: AuthUser) => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const session = await readSession();
        if (!session) {
          if (active) setStatus('signedOut');
          return;
        }
        const accessToken = await refreshAccessToken();
        if (!accessToken) {
          if (active) setStatus('signedOut');
          return;
        }
        const me = await authApi.currentUser();
        if (!active) return;
        setUser(me);
        setStatus('signedIn');
      } catch (cause) {
        if (cause instanceof ApiError && cause.status < 500) {
          await clearSession();
        }
        if (active) setStatus('signedOut');
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      async signIn(response) {
        await writeSession({ accessToken: response.accessToken, refreshToken: response.refreshToken });
        setUser(response.user);
        setStatus('signedIn');
      },
      async signOut() {
        try {
          await authApi.logout();
        } catch {
          // The local session is cleared even if the server is unreachable.
        }
        await clearSession();
        setUser(null);
        setStatus('signedOut');
      },
      replaceUser(next) {
        setUser(next);
      },
    }),
    [status, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return value;
}
