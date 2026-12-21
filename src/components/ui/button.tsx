import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { fontFamily, radius, space, useColors } from '@/theme';

import { AppText } from './app-text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  // When the visible label alone is ambiguous (a list of "Search" buttons, say).
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: Props) {
  const colors = useColors();
  const inactive = disabled || loading;

  const background = {
    primary: colors.oxblood,
    secondary: 'transparent',
    ghost: 'transparent',
    danger: colors.danger,
  }[variant];
  const foreground = {
    primary: colors.onOxblood,
    secondary: colors.ink,
    ghost: colors.oxblood,
    danger: colors.onOxblood,
  }[variant];

  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.base,
        { backgroundColor: background },
        variant === 'secondary' && { borderWidth: 1, borderColor: colors.ink },
        variant === 'ghost' && styles.ghost,
        pressed && styles.pressed,
        inactive && styles.inactive,
      ]}
    >
      <View style={styles.content}>
        {loading ? <ActivityIndicator color={foreground} /> : icon}
        <AppText variant="label" style={{ color: foreground, fontFamily: fontFamily.bodySemiBold }}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 48,
    borderRadius: radius.pill,
    paddingHorizontal: space.xl,
    justifyContent: 'center',
  },
  ghost: {
    minHeight: 44,
    paddingHorizontal: space.sm,
    alignSelf: 'flex-start',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  pressed: { opacity: 0.8 },
  inactive: { opacity: 0.5 },
});
