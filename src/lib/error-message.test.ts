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
