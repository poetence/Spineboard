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
};

// Page wrapper: paper background, safe areas, readable max width, keyboard avoidance.
export function Screen({ children, scroll = true, centered = false, underHeader = false }: Props) {
  const colors = useColors();
  const body = <View style={[styles.column, centered && styles.centered]}>{children}</View>;
  return (
    <SafeAreaView
      edges={underHeader ? ['left', 'right', 'bottom'] : undefined}
      style={[styles.flex, { backgroundColor: colors.paper }]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scroll ? (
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
