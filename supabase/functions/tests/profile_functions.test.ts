// Integration tests against the local stack (`supabase start`). They sign up real users and
// call the deployed functions over HTTP, so they cover JWT verification, Zod validation, the
// app_writer transaction and the database rules end to end.
import { assert, assertEquals } from '@std/assert';

const API_URL = Deno.env.get('SUPABASE_API_URL') ?? 'http://127.0.0.1:54321';
const PUBLISHABLE_KEY = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '';
const enabled = PUBLISHABLE_KEY.length > 0;

type Session = { accessToken: string; userId: string; email: string };

async function signUp(): Promise<Session> {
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

async function call(name: string, body: unknown, session?: Session, method = 'POST') {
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

const opts = { ignore: !enabled, sanitizeOps: false, sanitizeResources: false };

Deno.test('update-profile rejects requests without a user', opts, async () => {
  const res = await call('update-profile', { bio: 'hi' });
  assertEquals(res.status, 401);
});

Deno.test('update-profile validates input with Zod', opts, async () => {
  const me = await signUp();
  const unknown = await call('update-profile', { role: 'admin' }, me);
  assertEquals(unknown.status, 400);
  assertEquals(unknown.body.error.code, 'invalid_input');

  const badUsername = await call('update-profile', { username: 'no spaces!' }, me);
  assertEquals(badUsername.status, 400);
  assertEquals(badUsername.body.error.issues[0].path, 'username');

  const empty = await call('update-profile', {}, me);
  assertEquals(empty.status, 400);
});

Deno.test('update-profile onboards and edits the caller only', opts, async () => {
  const me = await signUp();
  const handle = `u${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;
  const res = await call(
    'update-profile',
    { username: `  ${handle.toUpperCase()} `, confirm_age: true, display_name: 'Me' },
    me,
  );
  assertEquals(res.status, 200, JSON.stringify(res.body));
  assertEquals(res.body.profile.id, me.userId);
  assertEquals(res.body.profile.username, handle);
  assert(res.body.profile.age_confirmed_at);

  const other = await signUp();
  const taken = await call('update-profile', { username: handle }, other);
  assertEquals(taken.status, 409);
  assertEquals(taken.body.error.code, 'username_taken');

  const reserved = await call('update-profile', { username: 'admin' }, other);
  assertEquals(reserved.body.error.code, 'username_reserved');
});

Deno.test('update-profile only accepts POST', opts, async () => {
  const me = await signUp();
  const res = await call('update-profile', null, me, 'GET');
  assertEquals(res.status, 405);
});

Deno.test('delete-account requires confirmation and removes the user', opts, async () => {
  const me = await signUp();
  const unconfirmed = await call('delete-account', {}, me);
  assertEquals(unconfirmed.status, 400);

  const res = await call('delete-account', { confirm: true }, me);
  assertEquals(res.status, 200, JSON.stringify(res.body));

  const signIn = await fetch(`${API_URL}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: PUBLISHABLE_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ email: me.email, password: 'correct-horse-9' }),
  });
  await signIn.body?.cancel();
  assertEquals(signIn.status, 400, 'deleted users cannot sign in');
});
