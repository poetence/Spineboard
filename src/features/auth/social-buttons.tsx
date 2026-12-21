import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { env } from '@/lib/env';
import { errorMessage } from '@/lib/error-message';
import { space } from '@/theme';

import { GoogleButton } from './google-button';
import { SignInCancelled, type SocialProvider, signInWithProvider } from './social-sign-in';

// Apple is listed first: App Store guideline 4.8 requires offering it wherever other social
// logins appear on iOS. Providers only show when enabled via EXPO_PUBLIC_AUTH_PROVIDERS.
export function SocialButtons() {
  const { t } = useTranslation();
  const [pending, setPending] = useState<SocialProvider | null>(null);
  const [error, setError] = useState<string | null>(null);
  const providers = (['apple', 'google'] as const).filter((p) => env.authProviders.includes(p));

  if (providers.length === 0) return null;

  async function start(provider: SocialProvider) {
    setError(null);
    setPending(provider);
    try {
      await signInWithProvider(provider);
    } catch (e) {
      if (!(e instanceof SignInCancelled)) setError(errorMessage(t, e));
    } finally {
      setPending(null);
    }
  }

  return (
    <View style={styles.container}>
      <FormMessage message={error} />
      {providers.map((p) => {
        const props = {
          label: t(`auth.continueWith.${p}`),
          loading: pending === p,
          disabled: pending !== null && pending !== p,
          onPress: () => void start(p),
        };
        return p === 'google' ? (
          <GoogleButton key={p} {...props} />
        ) : (
          <Button key={p} variant="secondary" {...props} />
        );
      })}
      <AppText variant="caption" color="fadedInk" style={styles.or}>
        {t('common.or')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.md },
  or: { textAlign: 'center' },
});
