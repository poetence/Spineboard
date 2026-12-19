import { validateCredentials } from './schemas';

describe('validateCredentials', () => {
  it('accepts a valid email and a password with letters and digits', () => {
    expect(validateCredentials({ email: 'reader@example.com', password: 'bookworm42' })).toEqual(
      {},
    );
  });

  it.each(['short1', 'onlyletters', '12345678'])('rejects weak password %p', (password) => {
    expect(validateCredentials({ email: 'reader@example.com', password })).toEqual({
      password: 'passwordWeak',
    });
  });

  it('rejects a malformed email', () => {
    expect(validateCredentials({ email: 'not-an-email', password: 'bookworm42' })).toEqual({
      email: 'emailInvalid',
    });
  });
});
