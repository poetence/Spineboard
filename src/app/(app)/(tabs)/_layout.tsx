import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/ui/icon';
import { useWide } from '@/hooks/use-wide';
import { fontFamily, useColors } from '@/theme';

const ICONS: Record<string, IconName> = {
  index: { ios: 'house', android: 'home', web: 'home' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  log: { ios: 'plus.circle', android: 'add_circle', web: 'add_circle' },
  ranked: { ios: 'list.number', android: 'format_list_numbered', web: 'format_list_numbered' },
  profile: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' },
};

// The navigator's own 49pt cuts our labels off: icon 28 + label up to 18 at its largest + padding.
const BAR_HEIGHT = 58;

export default function TabsLayout() {
  const { t } = useTranslation();
  const colors = useColors();
  const wide = useWide();
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      // A wide window has the site header instead.
      tabBar={wide ? () => null : undefined}
      screenOptions={({ route }) => ({
        headerShown: false,
        sceneStyle: { backgroundColor: colors.wall },
        tabBarStyle: {
          backgroundColor: colors.bar,
          borderTopColor: colors.rule,
          height: BAR_HEIGHT + insets.bottom,
        },
        tabBarActiveTintColor: colors.onBarActive,
        tabBarInactiveTintColor: colors.onBar,
        // Labels grow with the OS text size up to what the bar can hold under its icons.
        tabBarLabel: ({ color, children }) => (
          <Text
            maxFontSizeMultiplier={1.2}
            numberOfLines={1}
            style={{ color, fontFamily: fontFamily.bodyMedium, fontSize: 12, lineHeight: 15 }}
          >
            {children}
          </Text>
        ),
        tabBarIcon: ({ color, size }) => {
          const name = ICONS[route.name];
          return name ? <Icon name={name} color={color} size={size} /> : null;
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
