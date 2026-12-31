import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from './database.types';
import { env } from './env';
import { secureStorage } from './secure-storage';

const isWeb = Platform.OS === 'web';

export const supabase = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
  // Every read goes through TanStack Query, which does the retrying (src/lib/query-client.ts).
  // Both together would take about 25 seconds to report a lost connection.
  db: { retry: false },
  auth: {
    // Web uses localStorage (the default). Native uses the keychain/keystore.
    storage: isWeb ? undefined : secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    // PKCE for OAuth: the redirect returns a ?code= that /auth/callback exchanges. Email links
    // use token_hash instead (see src/features/auth/complete-redirect.ts).
    flowType: 'pkce',
    detectSessionInUrl: false,
  },
});

// On native, only refresh tokens while the app is in the foreground.
if (!isWeb) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}
