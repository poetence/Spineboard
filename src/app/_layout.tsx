import '@/i18n';

import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { AuthProvider, useAuth } from '@/features/auth/auth-provider';
import { isOnboarded, useMyProfile } from '@/features/profile/queries';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { errorMessage } from '@/lib/error-message';
import { queryClient } from '@/lib/query-client';
import { supabase } from '@/lib/supabase';
import { useColors } from '@/theme';
import { appFonts } from '@/theme/fonts';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(appFonts);
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <RootNavigator fontsReady={fontsLoaded || fontError !== null} />
      </AuthProvider>
    </QueryClientProvider>
  );
}

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { session, isLoading } = useAuth();
  const profile = useMyProfile();
  const colors = useColors();
  const scheme = useColorScheme();

  const signedIn = session !== null;
  const ready = fontsReady && !isLoading && (!signedIn || !profile.isPending);

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync();
  }, [ready]);

  if (!ready) return null;
  if (signedIn && profile.isError) {
    return <ProfileLoadError error={profile.error} onRetry={() => void profile.refetch()} />;
  }

  const onboarded = isOnboarded(profile.data);

  return (
    <>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.paper } }}
      >
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && onboarded}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Screen name="auth/callback" />
        <Stack.Screen name="reset-password" />
      </Stack>
    </>
  );
}

function ProfileLoadError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <Screen centered>
      <EmptyState title={t('common.appName')} body={errorMessage(t, error)} />
      <Button label={t('common.tryAgain')} onPress={onRetry} />
      <Button
        label={t('settings.signOut')}
        variant="secondary"
        onPress={() => void supabase.auth.signOut()}
      />
    </Screen>
  );
}
