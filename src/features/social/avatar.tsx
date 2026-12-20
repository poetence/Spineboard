import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { hashString } from '@/features/books/covers';
import { fontFamily, radius, useColors } from '@/theme';

// Initial on a color picked from the name, until avatar uploads arrive (M6). Decorative: the
// name always sits next to it, so screen readers skip it.
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const colors = useColors();
  const backgrounds = [colors.bottleGreen, colors.oxblood, colors.fadedBrick];
  const background = backgrounds[hashString(name) % backgrounds.length];
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.circle, { width: size, height: size, backgroundColor: background }]}
    >
      <AppText
        style={{
          color: colors.paper,
          fontFamily: fontFamily.display,
          fontSize: Math.round(size * 0.45),
          lineHeight: Math.round(size * 0.6),
        }}
      >
        {name.replace(/^@/, '').charAt(0).toUpperCase()}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
