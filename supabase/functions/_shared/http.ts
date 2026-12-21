// Request/response helpers for Edge Functions. Every handler body runs inside `handle`, which
// turns AppErrors and database `app:<code>` errors into JSON error responses.
import type { z } from 'zod';
import {
  type ApiErrorBody,
  APP_ERROR_STATUS,
  type AppErrorCode,
  type FieldIssue,
  isAppErrorCode,
} from './errors.ts';

export class AppError extends Error {
  constructor(
    readonly code: AppErrorCode,
    readonly detail?: string,
    readonly issues?: FieldIssue[],
  ) {
    super(code);
  }
}

export function json(body: unknown, status = 200): Response {
  return Response.json(body, { status });
}

function errorResponse(err: AppError): Response {
  const body: ApiErrorBody = { error: { code: err.code } };
  if (err.detail) body.error.detail = err.detail;
  if (err.issues) body.error.issues = err.issues;
  return json(body, APP_ERROR_STATUS[err.code]);
}

// Write functions raise `app:<code>` (SQLSTATE P0001) via private.raise_app_error.
export function fromDatabaseError(err: unknown): AppError | null {
  if (typeof err !== 'object' || err === null) return null;
  const { code, message, detail } = err as { code?: string; message?: string; detail?: string };
  if (code !== 'P0001' || !message?.startsWith('app:')) return null;
  const appCode = message.slice(4);
  if (!isAppErrorCode(appCode)) return null;
  // Only pass details through for codes whose detail never contains other users' data.
  const safeDetail = appCode === 'username_change_too_soon' || appCode === 'invalid_input'
    ? detail
    : undefined;
  return new AppError(appCode, safeDetail || undefined);
}

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof AppError) return errorResponse(err);
    const dbError = fromDatabaseError(err);
    if (dbError) return errorResponse(dbError);
    console.error(err);
    return errorResponse(new AppError('internal'));
  }
}

export function requirePost(req: Request): void {
  if (req.method !== 'POST') throw new AppError('method_not_allowed');
}

// Parse and validate a JSON body. Zod here is the authoritative validation.
export async function parseBody<S extends z.ZodType>(
  req: Request,
  schema: S,
): Promise<z.output<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new AppError('invalid_input', 'body must be JSON');
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new AppError(
      'invalid_input',
      undefined,
      result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    );
  }
  return result.data;
}
