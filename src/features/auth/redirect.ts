import * as Linking from 'expo-linking';

// Where Supabase sends people back after OAuth, email confirmation or a password-reset link.
// Web: http://localhost:8081/auth/callback. Native: spineboard://auth/callback.
// Each URL must be listed in Supabase Auth's redirect allow-list (supabase/config.jsonc locally,
// the dashboard for hosted projects).
export function authRedirectUrl(next?: 'reset-password'): string {
  return Linking.createURL('/auth/callback', next ? { queryParams: { next } } : undefined);
}
