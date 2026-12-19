import * as Linking from 'expo-linking';

export type AuthNext = 'app' | 'reset-password';

// Where Supabase sends people back after OAuth, email confirmation or a password-reset link.
// Web: http://localhost:8081/auth/callback?next=app. Native: spineboard://auth/callback?next=app.
//
// The URL always carries a query string, because the email templates in supabase/templates
// append "&token_hash=…&type=…" to it. Each URL must match Supabase Auth's redirect allow-list
// (supabase/config.jsonc locally, Authentication > URL Configuration when hosted); otherwise
// Supabase falls back to the Site URL and email links break.
export function authRedirectUrl(next: AuthNext = 'app'): string {
  return Linking.createURL('/auth/callback', { queryParams: { next } });
}
