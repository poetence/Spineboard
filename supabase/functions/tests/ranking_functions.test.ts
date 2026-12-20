// rank-insert and rank-remove over HTTP against the local stack, including the 409 path.
import { assert, assertEquals } from '@std/assert';
import postgres from 'postgres';
import { call, enabled, type Session, signUp } from './_http.ts';

const DB_URL = Deno.env.get('SUPABASE_DB_URL') ?? '';
const opts = {
  ignore: !enabled || DB_URL.length === 0,
  sanitizeOps: false,
  sanitizeResources: false,
};

async function withWorks(count: number, fn: (ids: string[]) => Promise<void>) {
  const sql = postgres(DB_URL, { prepare: false, max: 1, onnotice: () => {} });
  const rows = await sql`insert into public.works (title)
    select 'Ranking Test Book ' || n from generate_series(1, ${count}) n returning id`;
  const ids = rows.map((r) => r.id as string);
  try {
    await fn(ids);
  } finally {
    await sql`delete from public.works where id = any(${ids})`;
    await sql.end();
  }
}

async function markRead(me: Session, ids: string[]) {
  for (const workId of ids) {
    const res = await call('set-shelf', { workId, status: 'read' }, me);
    assertEquals(res.status, 200, JSON.stringify(res.body));
  }
}

Deno.test('ranking functions require a signed-in user', opts, async () => {
  for (const name of ['rank-insert', 'rank-remove']) {
    assertEquals((await call(name, {})).status, 401, name);
  }
});

Deno.test('rank-insert places books, checks answers and versions', opts, async () => {
  const me = await signUp();
  await withWorks(3, async ([a, b, c]) => {
    await markRead(me, [a!, b!, c!]);

    const first = await call('rank-insert', {
      workId: a,
      bucket: 'loved',
      position: 0,
      expectedVersion: 0,
      comparisons: [],
    }, me);
    assertEquals(first.status, 200, JSON.stringify(first.body));
    assertEquals(first.body.version, 1);

    const stale = await call('rank-insert', {
      workId: b,
      bucket: 'loved',
      position: 0,
      expectedVersion: 0,
      comparisons: [{ opponentWorkId: a, outcome: 'subject_better' }],
    }, me);
    assertEquals(stale.status, 409);
    assertEquals(stale.body.error.code, 'ranking_conflict');

    const dishonest = await call('rank-insert', {
      workId: b,
      bucket: 'loved',
      position: 0,
      expectedVersion: 1,
      comparisons: [{ opponentWorkId: a, outcome: 'opponent_better' }],
    }, me);
    assertEquals(dishonest.status, 400, 'a position the answers do not lead to');
    assertEquals(dishonest.body.error.code, 'invalid_input');

    const tooMany = await call('rank-insert', {
      workId: b,
      bucket: 'loved',
      position: 0,
      expectedVersion: 1,
      comparisons: Array.from({ length: 33 }, () => ({ opponentWorkId: a, outcome: 'too_close' })),
    }, me);
    assertEquals(tooMany.status, 400);
    assertEquals(tooMany.body.error.issues[0].path, 'comparisons');

    const second = await call('rank-insert', {
      workId: b,
      bucket: 'loved',
      position: 0,
      expectedVersion: 1,
      comparisons: [{ opponentWorkId: a, outcome: 'subject_better' }],
    }, me);
    assertEquals(second.status, 200, JSON.stringify(second.body));
    assertEquals(second.body.version, 2);

    const removed = await call('rank-remove', { workId: a, expectedVersion: 2 }, me);
    assertEquals(removed.status, 200);
    assertEquals(removed.body.version, 3);

    const gone = await call('rank-remove', { workId: a, expectedVersion: 3 }, me);
    assertEquals(gone.status, 404);
    assertEquals(gone.body.error.code, 'ranking_not_found');
  });
});

Deno.test('two devices racing on the same version: one wins, one gets 409', opts, async () => {
  const me = await signUp();
  await withWorks(2, async ([a, b]) => {
    await markRead(me, [a!, b!]);
    const results = await Promise.all(
      [a, b].map((workId) =>
        call('rank-insert', {
          workId,
          bucket: 'fine',
          position: 0,
          expectedVersion: 0,
          comparisons: [],
        }, me)
      ),
    );
    const statuses = results.map((r) => r.status).sort();
    assertEquals(statuses, [200, 409], JSON.stringify(results.map((r) => r.body)));
    const loser = results.find((r) => r.status === 409);
    assert(loser);
    assertEquals(loser.body.error.code, 'ranking_conflict');
  });
});

Deno.test('only read books can be ranked', opts, async () => {
  const me = await signUp();
  await withWorks(1, async ([a]) => {
    const res = await call('rank-insert', {
      workId: a,
      bucket: 'loved',
      position: 0,
      expectedVersion: 0,
      comparisons: [],
    }, me);
    assertEquals(res.status, 409);
    assertEquals(res.body.error.code, 'book_not_read');
  });
});
