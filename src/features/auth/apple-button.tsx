import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
} from 'expo-apple-authentication';
import { Image } from 'expo-image';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useColorScheme } from '@/hooks/use-color-scheme';
import { providerBrand, radius } from '@/theme';

const LOGO = {
  light: require('../../../assets/brand/vendor/apple-logo-black.png'),
  dark: require('../../../assets/brand/vendor/apple-logo-white.png'),
};
const HEIGHT = 48;

// "Continue with Apple" as Apple's guidelines require: black on light pages, white on dark ones.
// iOS has Apple's own button, which also translates itself. Elsewhere it's drawn to the same
// rules: Apple's logo file at the button's full height (it carries its own margins, so it's never
// cropped or padded), and the system font at 43% of the height.
export function AppleButton({
  label,
  onPress,
  loading = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
}) {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  const brand = providerBrand.apple[scheme];
  const inactive = disabled || loading;

  if (Platform.OS === 'ios') {
    return (
      <View style={inactive && styles.inactive} pointerEvents={inactive ? 'none' : 'auto'}>
        <AppleAuthenticationButton
          buttonType={AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={
            scheme === 'dark'
              ? AppleAuthenticationButtonStyle.WHITE
              : AppleAuthenticationButtonStyle.BLACK
          }
          cornerRadius={radius.md}
          onPress={onPress}
          style={styles.native}
        />
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: brand.fill },
        pressed && styles.pressed,
        inactive && styles.inactive,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={brand.text} style={styles.logo} />
      ) : (
        <Image source={LOGO[scheme]} style={styles.logo} contentFit="contain" accessible={false} />
      )}
      {/* Not AppText: Apple asks for the system font. */}
      <Text style={[styles.label, { color: brand.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  native: { height: HEIGHT, width: '100%' },
  base: {
    minHeight: HEIGHT,
    borderRadius: radius.md,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingEnd: 24,
  },
  logo: { width: HEIGHT, height: HEIGHT },
  label: { fontSize: 20, fontWeight: '500', flexShrink: 1 },
  pressed: { opacity: 0.8 },
  inactive: { opacity: 0.5 },
});
