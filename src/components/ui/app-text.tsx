import { Text, type TextProps } from 'react-native';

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
      style={[typeScale[variant], { color: colors[color], textAlign: 'auto' }, style]}
    />
  );
}
