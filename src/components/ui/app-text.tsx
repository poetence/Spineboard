import { I18nManager, StyleSheet, Text, type TextProps } from 'react-native';

import { type Colors, type TypeVariant, typeScale, useColors } from '@/theme';

type Props = TextProps & {
  variant?: TypeVariant;
  color?: keyof Colors;
};

export function AppText({ variant = 'body', color = 'ink', style, ...props }: Props) {
  const colors = useColors();
  return (
    <Text
      {...props}
      style={[
        typeScale[variant],
        // Tight display spacing would pull joined scripts like Arabic apart or together.
        I18nManager.isRTL && styles.rtl,
        { color: colors[color], textAlign: 'auto' },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({ rtl: { letterSpacing: 0 } });
