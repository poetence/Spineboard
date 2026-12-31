import { useColorScheme } from '@/hooks/use-color-scheme';

import { type Colors, coverLook, palette } from './tokens';

export * from './tokens';

export function useColors(): Colors {
  const scheme = useColorScheme();
  return palette[scheme === 'dark' ? 'dark' : 'light'];
}

export function useCoverLook() {
  return coverLook[useColorScheme() === 'dark' ? 'dark' : 'light'];
}
