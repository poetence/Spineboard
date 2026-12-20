// Public client configuration. Only EXPO_PUBLIC_* values are bundled, and they must be safe to
// ship to every user: the Supabase URL and its publishable (anon) key. Never put secrets here.
import { z } from 'zod';

const envSchema = z.object({
  supabaseUrl: z.url(),
  supabaseAnonKey: z.string().min(20),
  // Comma-separated OAuth providers enabled in Supabase for this environment, e.g. "apple,google".
  // Public web address that share links point at (e.g. https://spineboard.example). Optional:
  // on web the current origin is used, and native shares text only when it's unset.
  webUrl: z.url().optional(),
  authProviders: z
    .string()
    .optional()
    .transform((v) =>
      (v ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter((s): s is 'apple' | 'google' => s === 'apple' || s === 'google'),
    ),
});

// process.env.EXPO_PUBLIC_* must be referenced statically so Expo can inline the values.
const parsed = envSchema.safeParse({
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  authProviders: process.env.EXPO_PUBLIC_AUTH_PROVIDERS,
  webUrl: process.env.EXPO_PUBLIC_WEB_URL || undefined,
});

if (!parsed.success) {
  throw new Error(
    'Missing or invalid EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY. Copy .env.example to .env.local.',
  );
}

export const env = parsed.data;
