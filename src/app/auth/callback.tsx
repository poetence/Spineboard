// Landing route for OAuth (web), email confirmation and password-reset links. Supabase sends
// people here with ?code=… (PKCE); we exchange it for a session and move on.
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/theme';

export default function AuthCallback() {
  const { t } = useTranslation();
  const colors = useColors();
  const { code, next } = useLocalSearchParams<{ code?: string; next?: string }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function finish() {
      if (!code) {
        setFailed(true);
        return;
      }
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (cancelled) return;
      if (error) {
        setFailed(true);
        return;
      }
      router.replace(next === 'reset-password' ? '/reset-password' : '/');
    }
    void finish();
    return () => {
      cancelled = true;
    };
  }, [code, next]);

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
