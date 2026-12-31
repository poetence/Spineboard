import { I18nManager, Pressable, StyleSheet } from 'react-native';

import { formatNumber } from '@/i18n/format';
import { space, useColors } from '@/theme';

import { AppText } from './app-text';

// A full-width row that opens another screen, with an optional count of what's waiting there.
export function LinkRow({
  label,
  count = 0,
  onPress,
}: {
  label: string;
  count?: number;
  onPress: () => void;
}) {
  const colors = useColors();
  const waiting = count > 0 ? formatNumber(count) : null;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={waiting ? `${label}, ${waiting}` : label}
      style={({ pressed }) => [
        styles.row,
        { borderColor: colors.rule, opacity: pressed ? 0.7 : 1 },
      ]}
    >
      <AppText style={styles.label}>{label}</AppText>
      {waiting ? (
        <AppText variant="bodyStrong" color="accent">
          {waiting}
        </AppText>
      ) : null}
      <AppText
        variant="heading"
        color="mutedInk"
        style={I18nManager.isRTL ? styles.mirror : undefined}
      >
        ›
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 48,
    paddingVertical: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: { flex: 1 },
  // The arrow points the way you're going, so it flips in RTL.
  mirror: { transform: [{ scaleX: -1 }] },
});
