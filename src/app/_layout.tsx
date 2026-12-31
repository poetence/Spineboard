import '@/i18n';

import { QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, type Theme, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { LiveRegion } from '@/components/ui/announce';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { SiteHeader } from '@/components/ui/site-header';
import { AuthProvider, useAuth } from '@/features/auth/auth-provider';
import { isOnboarded, useMyProfile } from '@/features/profile/queries';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useWide } from '@/hooks/use-wide';
import { errorMessage } from '@/lib/error-message';
import { queryClient } from '@/lib/query-client';
import { supabase } from '@/lib/supabase';
import { type Colors, useColors } from '@/theme';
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

type RouteState = { signedIn: boolean; onboarded: boolean };

function RootNavigator({ fontsReady }: { fontsReady: boolean }) {
  const { session, isLoading } = useAuth();
  const profile = useMyProfile();
  const colors = useColors();
  const scheme = useColorScheme();
  const wide = useWide();

  // Route guards come from the last *settled* auth + profile state. While a just-signed-in
  // user's profile loads, the previous guards stay in place, so the navigator (and screens
  // outside the guards, like /auth/callback) stays mounted instead of blanking out.
  const signedIn = session !== null;
  const settled = fontsReady && !isLoading && (!signedIn || !profile.isPending);
  const current: RouteState | null = settled
    ? { signedIn, onboarded: isOnboarded(profile.data) }
    : null;
  const [lastSettled, setLastSettled] = useState<RouteState | null>(null);
  if (
    current &&
    (current.signedIn !== lastSettled?.signedIn || current.onboarded !== lastSettled?.onboarded)
  ) {
    setLastSettled(current);
  }
  const routes = current ?? lastSettled;

  useEffect(() => {
    if (routes) void SplashScreen.hideAsync();
  }, [routes]);

  // The native root view (behind the keyboard and screen edges) follows the theme too.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(colors.wall);
  }, [colors.wall]);

  // Only the very first load renders nothing (the splash screen is still up).
  if (!routes) return null;
  // Only when there is no profile at all: a failed background refetch keeps the cached profile
  // (TanStack sets isError but keeps data) and must not replace whatever the user is doing.
  if (signedIn && profile.isError && profile.data === undefined) {
    return <ProfileLoadError error={profile.error} onRetry={() => void profile.refetch()} />;
  }

  return (
    <ThemeProvider value={navigationTheme(scheme === 'dark', colors)}>
      {wide && routes.signedIn && routes.onboarded ? <SiteHeader /> : null}
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.wall } }}>
        <Stack.Protected guard={!routes.signedIn}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={routes.signedIn && !routes.onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={routes.signedIn && routes.onboarded}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        {/* Public profiles and share pages: open to everyone, RLS decides what they show. */}
        <Stack.Screen name="u" />
        <Stack.Screen name="auth/callback" />
        <Stack.Screen name="reset-password" />
      </Stack>
      <LiveRegion />
    </ThemeProvider>
  );
}

// The navigator's own surfaces (behind screen transitions, modals, default headers and tab
// bars) in our palette, so nothing flashes white in dark mode.
function navigationTheme(dark: boolean, colors: Colors): Theme {
  const base = dark ? DarkTheme : DefaultTheme;
  return {
    ...base,
    dark,
    colors: {
      ...base.colors,
      primary: colors.accent,
      background: colors.wall,
      card: colors.wall,
      text: colors.ink,
      border: colors.rule,
      notification: colors.accent,
    },
  };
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
