// Integration tests against the local stack (`supabase start`). They sign up real users and
// call the deployed functions over HTTP, so they cover JWT verification, Zod validation, the
// app_writer transaction and the database rules end to end.
import { assert, assertEquals } from '@std/assert';
import { API_URL, call, opts, PUBLISHABLE_KEY, signUp } from './_http.ts';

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
