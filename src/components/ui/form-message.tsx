import { StyleSheet, View } from 'react-native';

import { radius, space, useColors } from '@/theme';

import { AppText } from './app-text';

type Props = { message?: string | null; tone?: 'error' | 'success' };

export function FormMessage({ message, tone = 'error' }: Props) {
  const colors = useColors();
  if (!message) return null;
  const accent = tone === 'error' ? colors.danger : colors.bottleGreen;
  return (
    <View
      accessibilityRole={tone === 'error' ? 'alert' : 'text'}
      accessibilityLiveRegion="polite"
      style={[styles.box, { borderColor: accent, backgroundColor: colors.shelf }]}
    >
      <AppText variant="label" style={{ color: accent }}>
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
});
