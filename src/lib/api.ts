// Calls to our Edge Functions. Every write in the app goes through `callFunction`.
import { FunctionsHttpError } from '@supabase/supabase-js';

import { type AppErrorCode, type FieldIssue, isAppErrorCode } from '@shared/errors';

import { supabase } from './supabase';

export class ApiError extends Error {
  constructor(
    readonly code: AppErrorCode | 'network',
    readonly issues: FieldIssue[] = [],
    readonly detail?: string,
  ) {
    super(code);
  }
}

export async function callFunction<T>(name: string, body: object): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>(name, {
    body: body as Record<string, unknown>,
    method: 'POST',
  });
  if (!error) return data as T;

  if (error instanceof FunctionsHttpError) {
    const payload: unknown = await (error.context as Response).json().catch(() => null);
    const err = (payload as { error?: { code?: unknown; issues?: FieldIssue[]; detail?: string } })
      ?.error;
    if (err && isAppErrorCode(err.code)) throw new ApiError(err.code, err.issues ?? [], err.detail);
    throw new ApiError('internal');
  }
  throw new ApiError('network');
}
