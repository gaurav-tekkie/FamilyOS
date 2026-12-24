import { apiBaseUrl } from '@/lib/api/config';
import { clearSession, readSession, writeSession } from '@/lib/auth/storage';
import type { AuthResponse } from '@/lib/auth/types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly title: string,
    detail?: string,
  ) {
    super(detail ?? title);
  }
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  auth?: boolean;
  retry?: boolean;
};

let refreshInFlight: Promise<string | null> | null = null;

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options);
  if (response.status === 401 && options.auth !== false && options.retry !== false) {
    const accessToken = await refreshAccessToken();
    if (accessToken) {
      return api<T>(path, { ...options, retry: false });
    }
  }
  return parse<T>(response);
}

export async function refreshAccessToken(): Promise<string | null> {
  refreshInFlight ??= refreshOnce().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function refreshOnce(): Promise<string | null> {
  const session = await readSession();
  const web = typeof document !== 'undefined';
  if (!session && !web) {
    return null;
  }
  let response: Response;
  try {
    response = await send('/auth/refresh', {
      method: 'POST',
      body: session?.refreshToken ? { refreshToken: session.refreshToken } : {},
      auth: false,
    });
  } catch {
    return null;
  }
  if (!response.ok) {
    if (response.status < 500) {
      await clearSession();
    }
    return null;
  }
  const next = (await response.json()) as AuthResponse;
  await writeSession({ accessToken: next.accessToken, refreshToken: next.refreshToken ?? '' });
  return next.accessToken;
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const headers = new Headers({ accept: 'application/json' });
  if (options.body !== undefined) {
    headers.set('content-type', 'application/json');
  }
  if (typeof document !== 'undefined') {
    headers.set('x-familyos-client', 'web');
  }
  if (options.auth !== false) {
    const session = await readSession();
    if (session) {
      headers.set('authorization', `Bearer ${session.accessToken}`);
    }
  }
  return fetch(`${apiBaseUrl}${path}`, {
    method: options.method ?? 'GET',
    headers,
    credentials: typeof document !== 'undefined' ? 'include' : 'same-origin',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

async function parse<T>(response: Response): Promise<T> {
  if (response.status === 204) {
    return undefined as T;
  }
  const payload = (await response.json().catch(() => null)) as { title?: string; detail?: string } | null;
  if (!response.ok) {
    throw new ApiError(response.status, payload?.title ?? 'Request failed', payload?.detail);
  }
  return payload as T;
}
