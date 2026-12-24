import type { Request, Response } from 'express';
import { env } from '../../config/env.js';
import { isAllowedOrigin } from '../../middleware/cors.js';

export const REFRESH_COOKIE = 'familyos_refresh';

export function isTrustedWebClient(req: Request): boolean {
  const origin = req.header('origin');
  if (origin && !isAllowedOrigin(origin)) return false;
  return req.header('x-familyos-client') === 'web' || Boolean(origin);
}

export function readRefreshCookie(req: Request): string | null {
  const header = req.header('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === REFRESH_COOKIE) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

export function refreshCookieHeader(token: string, maxAgeSeconds: number, production = env.production || process.env.COOKIE_SECURE === 'true'): string {
  const parts = [
    `${REFRESH_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/api/v1/auth',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (production) parts.push('Secure');
  return parts.join('; ');
}

export function setRefreshCookie(res: Response, token: string): void {
  res.append('Set-Cookie', refreshCookieHeader(token, env.jwtRefreshTtlSeconds));
}

export function clearRefreshCookie(res: Response): void {
  res.append('Set-Cookie', refreshCookieHeader('', 0));
}
