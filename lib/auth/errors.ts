import { apiBaseUrl } from '@/lib/api/config';
import { ApiError } from '@/lib/api/client';

export function authErrorMessage(cause: unknown, fallback: string): string {
  if (cause instanceof ApiError) {
    return cause.message;
  }
  if (cause instanceof Error && cause.message) {
    if (/network request failed|failed to fetch|fetch failed|network error/i.test(cause.message)) {
      return `Could not reach the Family OS API at ${apiBaseUrl}. Use the same Wi-Fi as the computer running the API.`;
    }
    return cause.message;
  }
  return fallback;
}
