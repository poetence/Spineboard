// Error codes shared by Edge Functions and the app. The app maps each code to a translated
// message (`errors.<code>` in src/i18n), so never send user-facing prose from the server.
// Plain TypeScript, no runtime-specific imports: this file is used by Deno and by Metro.

export const APP_ERROR_STATUS = {
  unauthenticated: 401,
  forbidden: 403,
  blocked: 403,
  not_found: 404,
  profile_not_found: 404,
  method_not_allowed: 405,
  invalid_input: 400,
  username_taken: 409,
  username_reserved: 409,
  username_change_too_soon: 409,
  book_not_found: 404,
  upstream_unavailable: 502,
  read_not_found: 404,
  read_in_progress: 409,
  ranking_conflict: 409,
  book_not_read: 409,
  ranking_not_found: 404,
  follow_request_not_found: 404,
  avatar_invalid: 400,
  rate_limited: 429,
  import_not_found: 404,
  import_finished: 409,
  book_not_shelved: 409,
  internal: 500,
} as const;

export type AppErrorCode = keyof typeof APP_ERROR_STATUS;

export function isAppErrorCode(value: unknown): value is AppErrorCode {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(APP_ERROR_STATUS, value);
}

export type FieldIssue = { path: string; message: string };

export type ApiErrorBody = {
  error: {
    code: AppErrorCode;
    detail?: string;
    issues?: FieldIssue[];
  };
};
