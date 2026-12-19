// Landing route for OAuth (web, and Android deep links), email confirmation and password-reset
// links. See src/features/auth/complete-redirect.ts for the two link formats.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { completeAuthRedirect, parseAuthRedirect } from '@/features/auth/complete-redirect';
import { useColors } from '@/theme';

export default function AuthCallback() {
  const { t } = useTranslation();
  const colors = useColors();
  const params = useLocalSearchParams<{
    code?: string;
    token_hash?: string;
    type?: string;
    next?: string;
  }>();
  const [exchangeFailed, setExchangeFailed] = useState(false);
  const { code, token_hash: tokenHash, type, next } = params;
  const redirect = useMemo(
    () => parseAuthRedirect({ code, token_hash: tokenHash, type }),
    [code, tokenHash, type],
  );
  const failed = redirect === null || exchangeFailed;

  useEffect(() => {
    if (!redirect) return;
    let cancelled = false;
    completeAuthRedirect(redirect).then(
      () => {
        if (cancelled) return;
        const isReset = next === 'reset-password' || type === 'recovery';
        router.replace(isReset ? '/reset-password' : '/');
      },
      () => {
        if (!cancelled) setExchangeFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [redirect, next, type]);

  if (failed) {
    return (
      <Screen centered>
        <EmptyState title={t('common.appName')} body={t('auth.callback.failed')} />
        <Button
          label={t('auth.callback.backToSignIn')}
          onPress={() => router.replace('/sign-in')}
        />
      </Screen>
    );
  }

  return (
    <Screen centered>
      <ActivityIndicator color={colors.oxblood} accessibilityLabel={t('auth.callback.working')} />
    </Screen>
  );
}
