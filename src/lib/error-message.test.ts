import { AuthApiError } from '@supabase/supabase-js';
import type { TFunction } from 'i18next';

import { ApiError } from './api';
import { errorMessage, fieldErrors } from './error-message';

jest.mock('./supabase', () => ({ supabase: {} }));

const t = ((key: string) => key) as unknown as TFunction;

describe('errorMessage', () => {
  it('translates API error codes', () => {
    expect(errorMessage(t, new ApiError('username_taken'))).toBe('errors.username_taken');
  });

  it('translates known auth error codes', () => {
    const err = new AuthApiError('bad', 400, 'invalid_credentials');
    expect(errorMessage(t, err)).toBe('errors.auth.invalid_credentials');
  });

  it('falls back to a generic message', () => {
    expect(errorMessage(t, new Error('boom'))).toBe('errors.internal');
    expect(errorMessage(t, new AuthApiError('?', 400, 'something_new'))).toBe(
      'errors.auth.generic',
    );
  });
});

describe('fieldErrors', () => {
  it('maps API field issues to form fields', () => {
    const err = new ApiError('invalid_input', [{ path: 'username', message: 'x' }]);
    expect(fieldErrors(t, err)).toEqual({ username: 'errors.fields.usernameInvalid' });
  });

  it('ignores other errors', () => {
    expect(fieldErrors(t, new ApiError('internal'))).toEqual({});
  });
});

describe('network failures', () => {
  it.each([
    'TypeError: Failed to fetch',
    'NetworkError when attempting to fetch resource.',
    'Load failed',
    'Network request failed',
  ])('reads %j from a database read as a connection problem', (message) => {
    expect(errorMessage(t, { message, code: '' })).toBe('errors.network');
  });
  it('keeps other read errors as server errors', () => {
    expect(errorMessage(t, { message: 'permission denied', code: '42501' })).toBe(
      'errors.internal',
    );
  });
});
