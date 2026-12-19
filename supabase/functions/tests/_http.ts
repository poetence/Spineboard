// Shared helpers for the HTTP integration tests. They talk to the local stack
// (`supabase start` + `supabase functions serve`) and are skipped when it isn't configured.
import { assertEquals } from '@std/assert';

export const API_URL = Deno.env.get('SUPABASE_API_URL') ?? 'http://127.0.0.1:54321';
export const PUBLISHABLE_KEY = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '';
export const enabled = PUBLISHABLE_KEY.length > 0;

export type Session = { accessToken: string; userId: string; email: string };

export async function signUp(): Promise<Session> {
  const email = `fn-${crypto.randomUUID()}@test.local`;
  const res = await fetch(`${API_URL}/auth/v1/signup`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'correct-horse-9' }),
  });
  const body = await res.json();
  assertEquals(res.status, 200, JSON.stringify(body));
  return { accessToken: body.access_token, userId: body.user.id, email };
}

export async function call(name: string, body: unknown, session?: Session, method = 'POST') {
  const headers: Record<string, string> = {
    apikey: PUBLISHABLE_KEY,
    'content-type': 'application/json',
  };
  if (session) headers.authorization = `Bearer ${session.accessToken}`;
  const res = await fetch(`${API_URL}/functions/v1/${name}`, {
    method,
    headers,
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

export const opts = { ignore: !enabled, sanitizeOps: false, sanitizeResources: false };
