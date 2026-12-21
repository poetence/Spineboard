import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { fontFamily, useColors } from '@/theme';

export default function AppLayout() {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <Stack
      screenOptions={{
        contentStyle: { backgroundColor: colors.paper },
        headerStyle: { backgroundColor: colors.paper },
        headerTintColor: colors.ink,
        headerTitleStyle: { fontFamily: fontFamily.display },
        headerShadowVisible: false,
        headerBackTitle: t('common.back'),
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="profile/edit" options={{ title: t('profile.editTitle') }} />
      <Stack.Screen name="settings" options={{ title: t('settings.title') }} />
      <Stack.Screen name="import" options={{ title: t('import.title') }} />
      <Stack.Screen name="scan" options={{ title: t('scan.title'), presentation: 'modal' }} />
      <Stack.Screen name="book/[id]" options={{ title: '' }} />
      <Stack.Screen name="author/[id]" options={{ title: '' }} />
      <Stack.Screen
        name="log-read"
        options={{ title: t('library.logTitle'), presentation: 'modal' }}
      />
      <Stack.Screen name="rank" options={{ title: t('ranking.title'), presentation: 'modal' }} />
      <Stack.Screen name="requests" options={{ title: t('social.requestsTitle') }} />
      <Stack.Screen name="muted" options={{ title: t('settings.mutedAccounts') }} />
      <Stack.Screen name="blocked" options={{ title: t('settings.blockedAccounts') }} />
      <Stack.Screen name="report" options={{ title: t('report.action'), presentation: 'modal' }} />
    </Stack>
  );
}
