// Finishing an auth redirect, from two kinds of link:
//   * OAuth (PKCE): ?code=…, exchanged with the code verifier stored when sign-in started.
//   * Email links (confirmation, password reset): ?token_hash=…&type=…, verified with
//     verifyOtp. These need no local verifier, so they work on any device or browser.
//
// On Android the OAuth redirect reaches the app twice: as the auth-session result and as a
// deep link that opens /auth/callback. Both paths call completeAuthRedirect, which runs each
// code or token once and hands every caller the same result.
import type { EmailOtpType } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

export type AuthRedirect =
  { kind: 'code'; code: string } | { kind: 'otp'; tokenHash: string; type: EmailOtpType };

const EMAIL_OTP_TYPES: readonly EmailOtpType[] = [
  'signup',
  'email',
  'recovery',
  'invite',
  'magiclink',
  'email_change',
];

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function parseAuthRedirect(
  params: Record<string, string | string[] | undefined>,
): AuthRedirect | null {
  const code = first(params.code);
  if (code) return { kind: 'code', code };
  const tokenHash = first(params.token_hash);
  const type = first(params.type);
  if (tokenHash && type && (EMAIL_OTP_TYPES as string[]).includes(type)) {
    return { kind: 'otp', tokenHash, type: type as EmailOtpType };
  }
  return null;
}

const inFlight = new Map<string, Promise<void>>();

export function completeAuthRedirect(redirect: AuthRedirect): Promise<void> {
  const key = redirect.kind === 'code' ? `code:${redirect.code}` : `otp:${redirect.tokenHash}`;
  let pending = inFlight.get(key);
  if (!pending) {
    pending = (async () => {
      const { error } =
        redirect.kind === 'code'
          ? await supabase.auth.exchangeCodeForSession(redirect.code)
          : await supabase.auth.verifyOtp({ token_hash: redirect.tokenHash, type: redirect.type });
      if (error) throw error;
    })();
    inFlight.set(key, pending);
  }
  return pending;
}
