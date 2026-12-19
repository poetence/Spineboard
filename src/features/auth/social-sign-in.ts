// Apple and Google sign-in through Supabase Auth. We never see or store provider passwords.
//   * iOS + Apple: the native Sign in with Apple sheet, then signInWithIdToken.
//   * Everything else: Supabase's OAuth flow in a browser session (PKCE), returning to
//     /auth/callback where the code is exchanged for a session.
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

import { completeAuthRedirect } from './complete-redirect';
import { authRedirectUrl } from './redirect';

export type SocialProvider = 'apple' | 'google';

export class SignInCancelled extends Error {}

async function signInWithAppleNative(): Promise<void> {
  // Apple receives the SHA-256 of the nonce; Supabase gets the raw nonce and checks they match.
  const rawNonce = Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') throw new SignInCancelled();
    throw e;
  }
  if (!credential.identityToken) throw new Error('Apple did not return an identity token');
  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
    nonce: rawNonce,
  });
  if (error) throw error;
}

async function signInWithOAuth(provider: SocialProvider): Promise<void> {
  const redirectTo = authRedirectUrl();
  if (Platform.OS === 'web') {
    // Full-page redirect; /auth/callback finishes the job.
    const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo } });
    if (error) throw error;
    return;
  }
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') throw new SignInCancelled();
  const code = new URL(result.url).searchParams.get('code');
  if (!code) throw new Error('OAuth redirect did not include a code');
  // Shared with /auth/callback, which Android also opens for the same redirect.
  await completeAuthRedirect({ kind: 'code', code });
}

export async function signInWithProvider(provider: SocialProvider): Promise<void> {
  if (provider === 'apple' && Platform.OS === 'ios') return signInWithAppleNative();
  return signInWithOAuth(provider);
}
