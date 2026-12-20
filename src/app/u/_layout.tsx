import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { fontFamily, useColors } from '@/theme';

// Public profile pages. Outside the signed-in guard: shared links work for anyone, and RLS
// decides what each viewer sees.
export default function PeopleLayout() {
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
      <Stack.Screen name="[username]/index" options={{ title: '' }} />
      <Stack.Screen name="[username]/followers" options={{ title: t('social.followers') }} />
      <Stack.Screen name="[username]/following" options={{ title: t('social.followingTitle') }} />
      <Stack.Screen name="[username]/book/[workId]" options={{ title: '' }} />
    </Stack>
  );
}
