import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { ApiError, refreshAccessToken } from '@/lib/api/client';
import * as authApi from '@/lib/auth/api';
import { biometricLoginEnabled, clearBiometricLogin, readBiometricDeviceToken } from '@/lib/auth/biometric';
import { clearSession, readSession, writeSession } from '@/lib/auth/storage';
import type { AuthResponse, AuthUser } from '@/lib/auth/types';

type AuthStatus = 'loading' | 'locked' | 'signedIn' | 'signedOut';

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  signIn: (response: AuthResponse) => Promise<void>;
  signOut: () => Promise<void>;
  unlock: () => Promise<void>;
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
        if (!session && typeof document === 'undefined') {
          if (active) setStatus('signedOut');
          return;
        }
        if (session && await biometricLoginEnabled()) {
          if (active) setStatus('locked');
          return;
        }
        await restoreSession(active, setUser, setStatus);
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
        await writeSession({ accessToken: response.accessToken, refreshToken: response.refreshToken ?? '' });
        setUser(response.user);
        setStatus('signedIn');
      },
      async signOut() {
        try {
          const session = await readSession();
          const deviceToken = await readBiometricDeviceToken();
          await authApi.logout({
            refreshToken: session?.refreshToken || undefined,
            deviceToken: deviceToken ?? undefined,
          });
        } catch {
          // The local session is cleared even if the server is unreachable.
        }
        await clearBiometricLogin();
        await clearSession();
        setUser(null);
        setStatus('signedOut');
      },
      async unlock() {
        await restoreSession(true, setUser, setStatus);
      },
      replaceUser(next) {
        setUser(next);
      },
    }),
    [status, user],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

async function restoreSession(
  active: boolean,
  setUser: (user: AuthUser | null) => void,
  setStatus: (status: AuthStatus) => void,
): Promise<void> {
  const accessToken = await refreshAccessToken();
  if (!accessToken) {
    if (active) setStatus('signedOut');
    return;
  }
  const me = await authApi.currentUser();
  if (!active) return;
  setUser(me);
  setStatus('signedIn');
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return value;
}
