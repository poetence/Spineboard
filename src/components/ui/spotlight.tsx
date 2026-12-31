// The light on a cover: a lamp's pool in dark mode, sun on the wall in light mode. Decorative, so
// it's hidden from screen readers and ignores touches. Only covers get one (docs/REDESIGN.md).
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useSpotlightLook } from '@/theme';

// How far the light spills above and below its cover, and where its middle color sits (0 = center,
// 1 = edge). contrast.test.ts uses both to check the text under a lit cover.
export const SPILL = 90;
// Beside its text a cover is smaller and near the top of its screen, so its light is too.
const SIDE_SPILL = 50;
export const MIDDLE_STOP = 0.55;

// Just the light, filling and spilling past its parent. Draw it before (under) what it lights.
// strength: 0 (off) to 1.
export function Glow({ strength = 1, spill = SPILL }: { strength?: number; spill?: number }) {
  const look = useSpotlightLook();
  return (
    <View
      aria-hidden
      style={[
        styles.glow,
        {
          top: -spill,
          bottom: -spill,
          opacity: Math.max(0, Math.min(1, strength)),
          backgroundImage: `radial-gradient(ellipse closest-side at 50% 50%, ${look.core} 0%, ${look.middle} ${MIDDLE_STOP * 100}%, ${look.edge} 100%)`,
        },
      ]}
    />
  );
}

// A lit cover. The light spills over its neighbours, so it goes behind its siblings (zIndex); a
// container with content above it needs `behind` too.
// lamp={false} for a cover beside its text, where there's no room above it.
export function Spotlight({
  children,
  strength = 1,
  lamp = true,
}: {
  children: ReactNode;
  strength?: number;
  lamp?: boolean;
}) {
  const look = useSpotlightLook();
  return (
    <View style={styles.spotlight}>
      <Glow strength={strength} spill={lamp ? SPILL : SIDE_SPILL} />
      {lamp && look.lamp ? (
        <View
          aria-hidden
          style={[styles.lamp, { backgroundColor: look.lamp, boxShadow: look.lampGlow }]}
        />
      ) : null}
      {children}
    </View>
  );
}

export const behind = { zIndex: -1 } as const;

// For a view that draws something itself (a border, a background) around `behind` content. Without
// it, React Native puts that content under the view on iOS and Android, where it still shows but
// can't be tapped.
export const isolate = { isolation: 'isolate' } as const;

// Room above a lit cover for its lamp.
export const LAMP_SPACE = 28;

const styles = StyleSheet.create({
  spotlight: { alignSelf: 'center', zIndex: -1 },
  glow: {
    position: 'absolute',
    start: -70,
    end: -70,
    pointerEvents: 'none',
  },
  lamp: {
    position: 'absolute',
    top: -LAMP_SPACE,
    alignSelf: 'center',
    width: 46,
    height: 7,
    borderRadius: 4,
    pointerEvents: 'none',
  },
});
