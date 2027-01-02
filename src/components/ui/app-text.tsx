import { I18nManager, StyleSheet, Text, type TextProps } from 'react-native';

import { type Colors, type TypeVariant, typeScale, useColors } from '@/theme';

// Headings start out large, so they grow less than body text at iOS's accessibility sizes (as
// Apple's own do). Never below 200%.
const MAX_SCALE: Partial<Record<TypeVariant, number>> = {
  hero: 2,
  poster: 2,
  title: 2,
  heading: 2.6,
};

type Props = TextProps & {
  variant?: TypeVariant;
  color?: keyof Colors;
};

export function AppText({ variant = 'body', color = 'ink', style, ...props }: Props) {
  const colors = useColors();
  return (
    <Text
      maxFontSizeMultiplier={MAX_SCALE[variant]}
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
