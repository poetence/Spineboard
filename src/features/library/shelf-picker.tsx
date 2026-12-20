import { SHELF_STATUSES, type ShelfStatus } from '@shared/schemas/library';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { radius, space, useColors } from '@/theme';

type Props = {
  value: ShelfStatus | null;
  onChange: (status: ShelfStatus | null) => void;
  busy?: boolean;
};

// The four shelves as a single-choice row. Choosing the current shelf takes the book off.
export function ShelfPicker({ value, onChange, busy = false }: Props) {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <View
      style={styles.wrap}
      accessibilityRole="radiogroup"
      accessibilityLabel={t('library.shelf')}
    >
      {SHELF_STATUSES.map((status) => {
        const selected = value === status;
        return (
          <Pressable
            key={status}
            disabled={busy}
            onPress={() => onChange(selected ? null : status)}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected, disabled: busy }}
            accessibilityLabel={t(`library.shelves.${status}`)}
            accessibilityHint={selected ? t('library.removeFromShelfHint') : undefined}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: selected ? colors.oxblood : 'transparent',
                borderColor: selected ? colors.oxblood : colors.rule,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <AppText variant="label" color={selected ? 'onOxblood' : 'ink'}>
              {t(`library.shelves.${status}`)}
            </AppText>
          </Pressable>
        );
      })}
      {busy ? <ActivityIndicator color={colors.oxblood} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
  chip: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    minHeight: 40,
    justifyContent: 'center',
  },
});
