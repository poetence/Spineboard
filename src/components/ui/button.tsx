import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { radius, space, useColors } from '@/theme';

import { AppText } from './app-text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'dangerGhost';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  loading?: boolean;
  disabled?: boolean;
  icon?: ReactNode;
  // Ghost buttons sit at the start of the column; this centers one on a centered screen.
  centered?: boolean;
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
  centered = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: Props) {
  const colors = useColors();
  const inactive = disabled || loading;

  const background = {
    primary: colors.accent,
    secondary: colors.raised,
    ghost: 'transparent',
    danger: colors.danger,
    dangerGhost: 'transparent',
  }[variant];
  const foreground = {
    primary: colors.onAccent,
    secondary: colors.ink,
    ghost: colors.accent,
    danger: colors.onAccent,
    dangerGhost: colors.danger,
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
        (variant === 'ghost' || variant === 'dangerGhost') && styles.ghost,
        centered && styles.centered,
        pressed && styles.pressed,
        inactive && styles.inactive,
      ]}
    >
      <View style={styles.content}>
        {loading ? <ActivityIndicator color={foreground} /> : icon}
        <AppText variant="bodyStrong" style={[styles.label, { color: foreground }]}>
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
    paddingHorizontal: space.xl,
    justifyContent: 'center',
  },
  ghost: {
    minHeight: 44,
    paddingHorizontal: space.sm,
    alignSelf: 'flex-start',
  },
  centered: { alignSelf: 'center' },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  label: { flexShrink: 1, textAlign: 'center' },
  pressed: { opacity: 0.8 },
  inactive: { opacity: 0.5 },
});
