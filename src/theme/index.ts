import { useColorScheme } from '@/hooks/use-color-scheme';

import { type Colors, palette } from './tokens';

export * from './tokens';

export function useColors(): Colors {
  const scheme = useColorScheme();
  return palette[scheme === 'dark' ? 'dark' : 'light'];
}
