import { createClient, processLock } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from './database.types';
import { env } from './env';
import { secureStorage } from './secure-storage';

const isWeb = Platform.OS === 'web';

export const supabase = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    // Web uses localStorage (the default). Native uses the keychain/keystore.
    storage: isWeb ? undefined : secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    // PKCE everywhere: OAuth, email confirmation and password reset links return a ?code=
    // that the /auth/callback route exchanges for a session.
    flowType: 'pkce',
    detectSessionInUrl: false,
    lock: processLock,
  },
});

// On native, only refresh tokens while the app is in the foreground.
if (!isWeb) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void supabase.auth.startAutoRefresh();
    else void supabase.auth.stopAutoRefresh();
  });
}
