// Turn any error from our API or Supabase Auth into a translated, user-facing message.
import { isAuthError } from '@supabase/supabase-js';
import type { TFunction } from 'i18next';

import { ApiError } from './api';

const AUTH_CODES = [
  'invalid_credentials',
  'user_already_exists',
  'weak_password',
  'email_not_confirmed',
  'over_request_rate_limit',
] as const;

// What fetch throws when the network is down, by platform: Chrome, Firefox, Safari, React
// Native. Supabase reads pass it on as the error message.
const NETWORK_FAILURE = /Failed to fetch|NetworkError|Load failed|Network request failed/i;

export function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiError) return error.code === 'network';
  if (error instanceof Error || (typeof error === 'object' && error !== null)) {
    const message = (error as { message?: unknown }).message;
    return typeof message === 'string' && NETWORK_FAILURE.test(message);
  }
  return false;
}

export function errorMessage(t: TFunction, error: unknown): string {
  if (error instanceof ApiError) return t(`errors.${error.code}`);
  if (isNetworkError(error)) return t('errors.network');
  if (isAuthError(error)) {
    const code = AUTH_CODES.find((c) => c === error.code);
    if (code) return t(`errors.auth.${code}`);
    if (error.code === 'email_exists') return t('errors.auth.user_already_exists');
    return t('errors.auth.generic');
  }
  return t('errors.internal');
}

// Map Zod field issues (from our API) to a { field: message } object for forms.
export function fieldErrors(t: TFunction, error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || error.code !== 'invalid_input') return {};
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    if (issue.path === 'username') out.username = t('errors.fields.usernameInvalid');
    else if (issue.path) out[issue.path] = t('errors.fields.tooLong');
  }
  return out;
}
