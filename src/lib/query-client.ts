import { QueryClient } from '@tanstack/react-query';

import { ApiError } from './api';

// Retries live here only (the Supabase client's own are off: src/lib/supabase.ts), so a failed read
// says so after two retries, about 3 seconds.
//
// networkMode 'always': by default TanStack Query holds requests while the browser says it's
// offline, which leaves a spinner (and a save that goes out later, unasked). We try, fail and say
// we can't reach Spineboard. Coming back online still refetches what's on screen.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      networkMode: 'always',
      refetchOnReconnect: true,
      retry: (failureCount, error) => !(error instanceof ApiError) && failureCount < 2,
    },
    mutations: { retry: false, networkMode: 'always' },
  },
});
