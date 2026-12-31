import { GoogleSans_500Medium } from '@expo-google-fonts/google-sans/500Medium';
import { useFonts } from 'expo-font';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { fontFamily, providerBrand, radius, space } from '@/theme';

const G = require('../../../assets/images/google-g.png');

// "Continue with Google" as Google's branding guidelines require for a custom button: the
// standard color "G" at its fixed 20pt size, on Google's light or dark button colors (never our
// palette), with a 1pt outline, and the label in Google Sans Medium. Same size and behavior as
// our other buttons. Google Sans is a 2 MB font, so it loads here rather than with the app's
// fonts: only the sign-in screens fetch it, and the label shows in our own font until it's in.
export function GoogleButton({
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
  const brand = providerBrand.google[useColorScheme() === 'dark' ? 'dark' : 'light'];
  const [googleSans] = useFonts({ GoogleSans_500Medium });
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: brand.fill, borderColor: brand.stroke },
        pressed && styles.pressed,
        inactive && styles.inactive,
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator color={brand.text} style={styles.mark} />
        ) : (
          <Image source={G} style={styles.mark} contentFit="contain" accessible={false} />
        )}
        <AppText
          variant="bodyStrong"
          style={{
            color: brand.text,
            fontFamily: googleSans ? 'GoogleSans_500Medium' : fontFamily.bodySemiBold,
          }}
        >
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space.xl,
    justifyContent: 'center',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  mark: { width: 20, height: 20 },
  pressed: { opacity: 0.8 },
  inactive: { opacity: 0.5 },
});
