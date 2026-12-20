// follow, block, mute and report over HTTP against the local stack.
import { assert, assertEquals } from '@std/assert';
import { call, opts, type Session, signUp } from './_http.ts';

// A signed-up user who has finished onboarding (other people can only find those).
async function member(isPrivate = false): Promise<Session & { username: string }> {
  const session = await signUp();
  const username = `fn${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`;
  const res = await call(
    'update-profile',
    { username, confirm_age: true, is_private: isPrivate },
    session,
  );
  assertEquals(res.status, 200, JSON.stringify(res.body));
  return { ...session, username };
}

Deno.test('social functions require a signed-in user', opts, async () => {
  for (const name of ['follow', 'block', 'mute', 'report']) {
    assertEquals((await call(name, {})).status, 401, name);
  }
});

Deno.test('social functions validate input with Zod', opts, async () => {
  const me = await signUp();
  const bad = await call('follow', { userId: 'not-a-uuid', action: 'follow' }, me);
  assertEquals(bad.status, 400);
  assertEquals(bad.body.error.code, 'invalid_input');
  assertEquals(bad.body.error.issues[0].path, 'userId');

  const action = await call('follow', { userId: crypto.randomUUID(), action: 'stalk' }, me);
  assertEquals(action.status, 400);

  const list = await call('block', { action: 'list', userId: crypto.randomUUID() }, me);
  assertEquals(list.status, 400, 'list takes no user');

  const longDetails = await call('report', {
    targetType: 'profile',
    targetId: crypto.randomUUID(),
    reason: 'spam',
    details: 'x'.repeat(1001),
  }, me);
  assertEquals(longDetails.status, 400);
  assertEquals(longDetails.body.error.issues[0].path, 'details');
});

Deno.test('follow, requests and removing a follower', opts, async () => {
  const [me, pub, priv] = await Promise.all([member(), member(), member(true)]);

  const followPub = await call('follow', { userId: pub.userId, action: 'follow' }, me);
  assertEquals(followPub.status, 200, JSON.stringify(followPub.body));
  assertEquals(followPub.body.status, 'accepted');

  const request = await call('follow', { userId: priv.userId, action: 'follow' }, me);
  assertEquals(request.body.status, 'pending');

  const accept = await call('follow', { userId: me.userId, action: 'accept' }, priv);
  assertEquals(accept.body.status, 'accepted');

  const again = await call('follow', { userId: me.userId, action: 'accept' }, priv);
  assertEquals(again.status, 404);
  assertEquals(again.body.error.code, 'follow_request_not_found');

  const removed = await call('follow', { userId: me.userId, action: 'remove' }, priv);
  assertEquals(removed.body.status, 'none');

  const self = await call('follow', { userId: me.userId, action: 'follow' }, me);
  assertEquals(self.status, 400);

  const ghost = await call('follow', { userId: crypto.randomUUID(), action: 'follow' }, me);
  assertEquals(ghost.status, 404);
  assertEquals(ghost.body.error.code, 'profile_not_found');

  const unfollow = await call('follow', { userId: pub.userId, action: 'unfollow' }, me);
  assertEquals(unfollow.body.status, 'none');
});

Deno.test('block hides people both ways and lists them; unblock', opts, async () => {
  const [me, them] = await Promise.all([member(), member()]);
  assertEquals((await call('follow', { userId: me.userId, action: 'follow' }, them)).status, 200);

  const block = await call('block', { action: 'block', userId: them.userId }, me);
  assertEquals(block.status, 200, JSON.stringify(block.body));
  assertEquals(block.body.blocked, true);
  assertEquals((await call('block', { action: 'block', userId: them.userId }, me)).status, 200);

  const list = await call('block', { action: 'list' }, me);
  assertEquals(list.body.accounts.length, 1);
  assertEquals(list.body.accounts[0].username, them.username);
  assertEquals(list.body.accounts[0].userId, them.userId);

  const followBack = await call('follow', { userId: me.userId, action: 'follow' }, them);
  assertEquals(followBack.status, 404, 'someone you blocked cannot find you');

  const unblock = await call('block', { action: 'unblock', userId: them.userId }, me);
  assertEquals(unblock.body.blocked, false);
  assertEquals((await call('block', { action: 'list' }, me)).body.accounts.length, 0);
});

Deno.test('mute and unmute', opts, async () => {
  const [me, them] = await Promise.all([member(), member()]);
  const mute = await call('mute', { userId: them.userId, muted: true }, me);
  assertEquals(mute.status, 200, JSON.stringify(mute.body));
  assertEquals(mute.body.muted, true);
  assertEquals((await call('mute', { userId: them.userId, muted: false }, me)).body.muted, false);
  assertEquals((await call('mute', { userId: me.userId, muted: true }, me)).status, 400);
});

Deno.test('report a profile once while it is open', opts, async () => {
  const [me, them] = await Promise.all([member(), member()]);
  const first = await call('report', {
    targetType: 'profile',
    targetId: them.userId,
    reason: 'spam',
    details: '  Selling things  ',
  }, me);
  assertEquals(first.status, 200, JSON.stringify(first.body));
  assert(typeof first.body.reportId === 'string');

  const second = await call('report', {
    targetType: 'profile',
    targetId: them.userId,
    reason: 'harassment',
  }, me);
  assertEquals(second.body.reportId, first.body.reportId);

  const self = await call(
    'report',
    { targetType: 'profile', targetId: me.userId, reason: 'spam' },
    me,
  );
  assertEquals(self.status, 400);

  const missing = await call('report', {
    targetType: 'read',
    targetId: crypto.randomUUID(),
    reason: 'spoilers',
  }, me);
  assertEquals(missing.status, 404);
});
