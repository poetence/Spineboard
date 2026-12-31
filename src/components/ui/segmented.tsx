import { Pressable, StyleSheet, View } from 'react-native';

import { radius, space, useColors } from '@/theme';

import { AppText } from './app-text';

// A two-or-three-way switch (tabs within a screen).
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  choice = false,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  // Picks a value in a form, rather than switching what's on screen.
  choice?: boolean;
}) {
  const colors = useColors();
  return (
    <View
      style={[styles.segmented, { backgroundColor: colors.track }]}
      accessibilityRole={choice ? 'radiogroup' : 'tablist'}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole={choice ? 'radio' : 'tab'}
            accessibilityState={choice ? { checked: selected } : { selected }}
            style={[
              styles.segment,
              // The outline marks the choice for anyone who can't tell the two fills apart.
              selected && { backgroundColor: colors.raised, borderColor: colors.outline },
            ]}
          >
            <AppText variant="label" color={selected ? 'ink' : 'mutedInk'} style={styles.label}>
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  segmented: {
    flexDirection: 'row',
    borderRadius: radius.md,
    padding: space.xs,
  },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: space.sm,
    paddingHorizontal: space.xs,
    borderWidth: 1,
    borderColor: 'transparent',
    borderRadius: radius.sm,
    minHeight: 40,
    justifyContent: 'center',
  },
  label: { textAlign: 'center' },
});
