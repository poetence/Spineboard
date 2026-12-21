// avatar (prepare, set, remove) and photo cleanup on account deletion, over HTTP against the
// local stack.
import { assert, assertEquals, assertMatch } from '@std/assert';
import { API_URL, call, opts, PUBLISHABLE_KEY, type Session, signUp } from './_http.ts';

// Enough of a JPEG for the checks: the SOI marker, an APP0 marker and some bytes.
const JPEG = new Uint8Array([
  0xff,
  0xd8,
  0xff,
  0xe0,
  0x00,
  0x10,
  0x4a,
  0x46,
  0x49,
  0x46,
  0xff,
  0xd9,
]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// A RIFF header of type WEBP and a VP8L chunk tag.
const WEBP = new TextEncoder().encode('RIFF\x04\x00\x00\x00WEBPVP8L');

async function member(): Promise<Session> {
  const session = await signUp();
  const username = `av${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;
  const res = await call('update-profile', { username, confirm_age: true }, session);
  assertEquals(res.status, 200, JSON.stringify(res.body));
  return session;
}

// prepare, then upload to the signed URL the way the app does (Storage's upload/sign endpoint).
async function upload(
  session: Session,
  bytes: Uint8Array<ArrayBuffer>,
  format: 'jpeg' | 'webp' = 'jpeg',
): Promise<string> {
  const prepared = await call('avatar', { action: 'prepare', format }, session);
  assertEquals(prepared.status, 200, JSON.stringify(prepared.body));
  const { path, token } = prepared.body;
  const res = await fetch(
    `${API_URL}/storage/v1/object/upload/sign/avatars/${path}?token=${encodeURIComponent(token)}`,
    {
      method: 'PUT',
      headers: { apikey: PUBLISHABLE_KEY, 'content-type': `image/${format}` },
      body: bytes,
    },
  );
  assertEquals(res.status, 200, await res.text());
  return path;
}

async function publicStatus(path: string): Promise<number> {
  const res = await fetch(`${API_URL}/storage/v1/object/public/avatars/${path}`);
  await res.body?.cancel();
  return res.status;
}

Deno.test('avatar requires a signed-in user and valid input', opts, async () => {
  assertEquals((await call('avatar', { action: 'prepare' })).status, 401);
  const me = await signUp();
  const bad = await call('avatar', { action: 'upload' }, me);
  assertEquals(bad.status, 400);
  assertEquals(bad.body.error.code, 'invalid_input');
  assertEquals((await call('avatar', { action: 'set' }, me)).status, 400, 'set needs a path');
});

Deno.test('a photo can be uploaded, replaced and removed', opts, async () => {
  const me = await member();
  const first = await upload(me, JPEG);
  assertMatch(first, new RegExp(`^${me.userId}/[0-9a-f-]{36}\\.jpg$`));

  const set = await call('avatar', { action: 'set', path: first }, me);
  assertEquals(set.status, 200, JSON.stringify(set.body));
  assertEquals(set.body.profile.avatar_path, first);
  assertEquals(await publicStatus(first), 200, 'anyone can load the photo');

  const second = await upload(me, JPEG);
  const replaced = await call('avatar', { action: 'set', path: second }, me);
  assertEquals(replaced.body.profile.avatar_path, second);
  assert((await publicStatus(first)) >= 400, 'the old photo is deleted');

  const removed = await call('avatar', { action: 'remove' }, me);
  assertEquals(removed.status, 200);
  assertEquals(removed.body.profile.avatar_path, null);
  assert((await publicStatus(second)) >= 400, 'removing deletes the photo');
});

Deno.test('only your own JPEG uploads can become your photo', opts, async () => {
  const [me, other] = await Promise.all([member(), member()]);
  const theirs = await upload(other, JPEG);
  const steal = await call('avatar', { action: 'set', path: theirs }, me);
  assertEquals(steal.status, 400);
  assertEquals(steal.body.error.code, 'avatar_invalid');
  assertEquals(await publicStatus(theirs), 200, 'and their upload is untouched');

  const traversal = await call('avatar', { action: 'set', path: `${me.userId}/../${theirs}` }, me);
  assertEquals(traversal.status, 400, 'a path out of your folder (too long for Zod, too)');
  const dots = await call('avatar', { action: 'set', path: `${me.userId}/../x.jpg` }, me);
  assertEquals(dots.body.error.code, 'avatar_invalid');

  const missing = await call(
    'avatar',
    { action: 'set', path: `${me.userId}/${crypto.randomUUID()}.jpg` },
    me,
  );
  assertEquals(missing.body.error.code, 'avatar_invalid', 'a file that was never uploaded');

  const notJpeg = await upload(me, PNG);
  const rejected = await call('avatar', { action: 'set', path: notJpeg }, me);
  assertEquals(rejected.body.error.code, 'avatar_invalid', 'a JPEG content type is not enough');
  assert((await publicStatus(notJpeg)) >= 400, 'the rejected file is deleted');
});

Deno.test('a WebP photo works, but only if the file is one', opts, async () => {
  const me = await member();
  const webp = await upload(me, WEBP, 'webp');
  assertMatch(webp, /\.webp$/);
  const set = await call('avatar', { action: 'set', path: webp }, me);
  assertEquals(set.status, 200, JSON.stringify(set.body));
  assertEquals(set.body.profile.avatar_path, webp);

  const disguised = await upload(me, JPEG, 'webp');
  const rejected = await call('avatar', { action: 'set', path: disguised }, me);
  assertEquals(rejected.body.error.code, 'avatar_invalid', 'a JPEG named .webp');
  assertEquals((await call('avatar', { action: 'prepare', format: 'png' }, me)).status, 400);
});

Deno.test('uploads that are never set are capped', opts, async () => {
  const me = await member();
  for (let i = 0; i < 3; i++) await upload(me, JPEG);
  const refused = await call('avatar', { action: 'prepare' }, me);
  assertEquals(refused.status, 429);
  assertEquals(refused.body.error.code, 'rate_limited');
});

Deno.test("setting a photo leaves another device's upload alone", opts, async () => {
  const me = await member();
  const [fromPhone, fromLaptop] = [await upload(me, JPEG), await upload(me, JPEG)];
  assertEquals((await call('avatar', { action: 'set', path: fromPhone }, me)).status, 200);
  assertEquals(await publicStatus(fromLaptop), 200, 'the other upload is still there');
  const later = await call('avatar', { action: 'set', path: fromLaptop }, me);
  assertEquals(later.status, 200, JSON.stringify(later.body));
  assert((await publicStatus(fromPhone)) >= 400, 'and replaces the photo as usual');
});

Deno.test('deleting your account deletes your photo', opts, async () => {
  const me = await member();
  const path = await upload(me, JPEG);
  assertEquals((await call('avatar', { action: 'set', path }, me)).status, 200);
  const deleted = await call('delete-account', { confirm: true }, me);
  assertEquals(deleted.status, 200, JSON.stringify(deleted.body));
  assert((await publicStatus(path)) >= 400);
});
