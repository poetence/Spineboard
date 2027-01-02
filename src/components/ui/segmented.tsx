import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { radius, space, useColors } from '@/theme';

import { AppText } from './app-text';

// The least one of three segments needs: its longest word ("Finished") at the default text size,
// which grows with the text, plus its padding and border, which don't.
const WORD_WIDTH = 58;
const SEGMENT_INSET = 2 * space.xs + 2;

// A two-or-three-way switch (tabs within a screen). Three that don't fit side by side at a
// large text size wrap onto more rows instead of splitting words.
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
  const { fontScale } = useWindowDimensions();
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
              options.length > 2 && { flexBasis: WORD_WIDTH * fontScale + SEGMENT_INSET },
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
    flexWrap: 'wrap',
    borderRadius: radius.md,
    padding: space.xs,
  },
  segment: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    maxWidth: '100%',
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
