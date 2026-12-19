import { completeAuthRedirect, parseAuthRedirect } from './complete-redirect';

const mockExchange = jest.fn();
const mockVerifyOtp = jest.fn();

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      exchangeCodeForSession: (...a: unknown[]) => mockExchange(...a),
      verifyOtp: (...a: unknown[]) => mockVerifyOtp(...a),
    },
  },
}));

beforeEach(() => {
  mockExchange.mockReset();
  mockVerifyOtp.mockReset();
});

describe('parseAuthRedirect', () => {
  it('reads an OAuth/PKCE code', () => {
    expect(parseAuthRedirect({ code: 'abc', next: 'app' })).toEqual({ kind: 'code', code: 'abc' });
  });

  it('reads an email token hash', () => {
    expect(parseAuthRedirect({ token_hash: 'h', type: 'recovery' })).toEqual({
      kind: 'otp',
      tokenHash: 'h',
      type: 'recovery',
    });
  });

  it('rejects unknown email link types and empty links', () => {
    expect(parseAuthRedirect({ token_hash: 'h', type: 'sms' })).toBeNull();
    expect(parseAuthRedirect({ next: 'app' })).toBeNull();
  });
});

describe('completeAuthRedirect', () => {
  it('exchanges a code only once, even when two callers race (Android deep link + auth session)', async () => {
    mockExchange.mockResolvedValue({ error: null });
    await Promise.all([
      completeAuthRedirect({ kind: 'code', code: 'race' }),
      completeAuthRedirect({ kind: 'code', code: 'race' }),
    ]);
    await completeAuthRedirect({ kind: 'code', code: 'race' });
    expect(mockExchange).toHaveBeenCalledTimes(1);
  });

  it('gives every caller the same failure', async () => {
    mockExchange.mockResolvedValue({ error: new Error('expired') });
    const a = completeAuthRedirect({ kind: 'code', code: 'bad' });
    const b = completeAuthRedirect({ kind: 'code', code: 'bad' });
    await expect(a).rejects.toThrow('expired');
    await expect(b).rejects.toThrow('expired');
    expect(mockExchange).toHaveBeenCalledTimes(1);
  });

  it('verifies email links with verifyOtp', async () => {
    mockVerifyOtp.mockResolvedValue({ error: null });
    await completeAuthRedirect({ kind: 'otp', tokenHash: 'h1', type: 'email' });
    expect(mockVerifyOtp).toHaveBeenCalledWith({ token_hash: 'h1', type: 'email' });
  });
});
