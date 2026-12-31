import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { maxContentWidth, space, useColors } from '@/theme';

type Props = {
  children: ReactNode;
  scroll?: boolean;
  centered?: boolean;
  // For screens below a navigation header, which already pads for the status bar.
  underHeader?: boolean;
  // Above the tab bar, which already pads for the bottom safe area.
  inTabs?: boolean;
  // For a virtualized list, which scrolls by itself: no column or scroll view. Give the list
  // screenColumn as its contentContainerStyle.
  bare?: boolean;
};

// Page wrapper: wall background, safe areas, readable max width, keyboard avoidance.
export function Screen({
  children,
  scroll = true,
  centered = false,
  underHeader = false,
  inTabs = false,
  bare = false,
}: Props) {
  const colors = useColors();
  const body = <View style={[styles.column, centered && styles.centered]}>{children}</View>;
  return (
    <SafeAreaView
      edges={[
        'left',
        'right',
        ...(underHeader ? [] : (['top'] as const)),
        ...(inTabs ? [] : (['bottom'] as const)),
      ]}
      style={[styles.flex, { backgroundColor: colors.wall }]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {bare ? (
          children
        ) : scroll ? (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {body}
          </ScrollView>
        ) : (
          body
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  column: {
    flexGrow: 1,
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: space.xl,
    paddingVertical: space.xl,
    gap: space.lg,
  },
  centered: { justifyContent: 'center' },
});

export const screenColumn = styles.column;
