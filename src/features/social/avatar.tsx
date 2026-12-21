import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { hashString } from '@/features/books/covers';
import { env } from '@/lib/env';
import { fontFamily, radius, useColors } from '@/theme';

// Public URL of a profile photo (the avatars bucket is public; the path comes from the profile,
// which RLS governs).
export function avatarUrl(path: string): string {
  return `${env.supabaseUrl}/storage/v1/object/public/avatars/${path}`;
}

// The person's photo, or their initial on a color picked from the name (also while the photo
// loads, or if it fails). Decorative: the name always sits next to it, so screen readers skip it.
export function Avatar({
  name,
  path = null,
  size = 40,
}: {
  name: string;
  path?: string | null;
  size?: number;
}) {
  const colors = useColors();
  const [failed, setFailed] = useState<string | null>(null);
  const backgrounds = [colors.bottleGreen, colors.oxblood, colors.fadedBrick];
  const background = backgrounds[hashString(name) % backgrounds.length];
  const showPhoto = path !== null && failed !== path;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.circle, { width: size, height: size, backgroundColor: background }]}
    >
      {/* Sized to the circle, not the OS text size (like cover art): it's decorative. */}
      <AppText
        allowFontScaling={false}
        style={{
          color: colors.paper,
          fontFamily: fontFamily.display,
          fontSize: Math.round(size * 0.45),
          lineHeight: Math.round(size * 0.6),
        }}
      >
        {name.replace(/^@/, '').charAt(0).toUpperCase()}
      </AppText>
      {showPhoto ? (
        <Image
          source={{ uri: avatarUrl(path) }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          onError={() => setFailed(path)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
