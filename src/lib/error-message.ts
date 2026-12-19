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

export function errorMessage(t: TFunction, error: unknown): string {
  if (error instanceof ApiError) return t(`errors.${error.code}`);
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
