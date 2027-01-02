import { useWindowDimensions } from 'react-native';

// For text beside something else in a wrapping row: takes at least `width` (at the default text
// size) and more as the text grows, so large text moves to its own row instead of splitting words.
// No flexShrink: Yoga ignores the flexBasis of a row's only child that both grows and shrinks.
export function useTextWidth() {
  const { fontScale } = useWindowDimensions();
  return (width: number) =>
    ({ flexGrow: 1, flexBasis: width * fontScale, maxWidth: '100%' }) as const;
}
