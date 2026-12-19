import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { space, useColors } from '@/theme';

import { AppText } from './app-text';

type Props = { title: string; body: string; action?: ReactNode };

// A quiet, typographic empty state: a stack of "spines" instead of a stock illustration.
export function EmptyState({ title, body, action }: Props) {
  const colors = useColors();
  const spines = [colors.oxblood, colors.bottleGreen, colors.gilt, colors.fadedBrick];
  return (
    <View style={styles.container}>
      <View
        style={styles.spines}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {spines.map((color, i) => (
          <View
            key={color}
            style={[styles.spine, { backgroundColor: color, height: 56 + ((i * 13) % 24) }]}
          />
        ))}
      </View>
      <AppText variant="heading" style={styles.center} accessibilityRole="header">
        {title}
      </AppText>
      <AppText color="fadedInk" style={styles.center}>
        {body}
      </AppText>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: space.md, paddingVertical: space.xxxl },
  spines: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs, marginBottom: space.sm },
  spine: { width: 14, borderRadius: 2 },
  center: { textAlign: 'center' },
});
