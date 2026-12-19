import { Tabs } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useTranslation } from 'react-i18next';

import { fontFamily, useColors } from '@/theme';

type IconName = SymbolViewProps['name'];

const ICONS: Record<string, IconName> = {
  index: { ios: 'house', android: 'home', web: 'home' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  log: { ios: 'plus.circle', android: 'add_circle', web: 'add_circle' },
  ranked: { ios: 'list.number', android: 'format_list_numbered', web: 'format_list_numbered' },
  profile: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
};

export default function TabsLayout() {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <Tabs
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneStyle: { backgroundColor: colors.paper },
        tabBarStyle: { backgroundColor: colors.paper, borderTopColor: colors.rule },
        tabBarActiveTintColor: colors.oxblood,
        tabBarInactiveTintColor: colors.fadedInk,
        tabBarLabelStyle: { fontFamily: fontFamily.bodyMedium },
        tabBarIcon: ({ color, size }) => {
          const name = ICONS[route.name];
          return name ? <SymbolView name={name} tintColor={color} size={size} /> : null;
        },
      })}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.home') }} />
      <Tabs.Screen name="search" options={{ title: t('tabs.search') }} />
      <Tabs.Screen name="log" options={{ title: t('tabs.log') }} />
      <Tabs.Screen name="ranked" options={{ title: t('tabs.ranked') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
    </Tabs>
  );
}
