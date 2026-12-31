import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

import { wideBreakpoint } from '@/theme/tokens';

const QUERY = `(min-width: ${wideBreakpoint}px)`;
const canMatch = () => Platform.OS === 'web' && typeof window.matchMedia === 'function';

function subscribe(onChange: () => void) {
  if (!canMatch()) return () => {};
  const list = window.matchMedia(QUERY);
  list.addEventListener('change', onChange);
  return () => list.removeEventListener('change', onChange);
}

// Whether the web app has a window wide enough for its desktop layouts. Always false in the native
// apps, and on the server, which can't know: it matches the first render, then updates.
export function useWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => canMatch() && window.matchMedia(QUERY).matches,
    () => false,
  );
}
