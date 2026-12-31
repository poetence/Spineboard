import { Tabs } from 'expo-router';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useTranslation } from 'react-i18next';
import { Platform, Text, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fontFamily, useColors } from '@/theme';

type IconName = SymbolViewProps['name'];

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
  const insets = useSafeAreaInsets();
  // On Android and web, SymbolView draws the icon as a font glyph that scales with the OS text
  // size inside a fixed box, so large text clips it. Divide the glyph size by the font scale
  // and keep the box at full size (its style wins over the size-derived one). iOS draws SF
  // Symbols at the given size, whatever the text size, so it keeps the size as is.
  const { fontScale } = useWindowDimensions();
  const glyphScale = Platform.OS === 'ios' ? 1 : fontScale;
  return (
    <Tabs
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
          return name ? (
            <SymbolView
              name={name}
              tintColor={color}
              size={size / glyphScale}
              style={{ width: size, height: size }}
            />
          ) : null;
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
