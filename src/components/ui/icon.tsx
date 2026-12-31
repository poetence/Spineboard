import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { type ColorValue, Platform, useWindowDimensions } from 'react-native';

export type IconName = SymbolViewProps['name'];

// A system icon: SF Symbols on iOS, Material Symbols elsewhere. Decorative: whatever it sits in
// carries the label.
export function Icon({ name, size, color }: { name: IconName; size: number; color: ColorValue }) {
  // On Android and web, SymbolView draws the icon as a font glyph that scales with the OS text
  // size inside a fixed box, so large text clips it. Divide the glyph size by the font scale
  // and keep the box at full size (its style wins over the size-derived one). iOS draws SF
  // Symbols at the given size, whatever the text size, so it keeps the size as is.
  const { fontScale } = useWindowDimensions();
  const glyphScale = Platform.OS === 'ios' ? 1 : fontScale;
  return (
    <SymbolView
      name={name}
      tintColor={color}
      size={size / glyphScale}
      style={{ width: size, height: size }}
    />
  );
}
