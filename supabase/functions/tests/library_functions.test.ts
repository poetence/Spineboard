// set-shelf, log-read and delete-read over HTTP against the local stack.
import { assert, assertEquals } from '@std/assert';
import postgres from 'postgres';
import { API_URL, call, enabled, PUBLISHABLE_KEY, type Session, signUp } from './_http.ts';

const DB_URL = Deno.env.get('SUPABASE_DB_URL') ?? '';
const opts = {
  ignore: !enabled || DB_URL.length === 0,
  sanitizeOps: false,
  sanitizeResources: false,
};

async function withWork(fn: (workId: string) => Promise<void>) {
  const sql = postgres(DB_URL, { prepare: false, max: 1, onnotice: () => {} });
  const [{ id }] = await sql`insert into public.works (title) values ('Library Test Book')
                             returning id`;
  try {
    await fn(id);
  } finally {
    await sql`delete from public.works where id = ${id}`;
    await sql.end();
  }
}

async function myShelf(me: Session, workId: string): Promise<string | null> {
  const res = await fetch(
    `${API_URL}/rest/v1/shelf_entries?select=status&user_id=eq.${me.userId}&work_id=eq.${workId}`,
    { headers: { apikey: PUBLISHABLE_KEY, authorization: `Bearer ${me.accessToken}` } },
  );
  const rows = await res.json();
  return rows[0]?.status ?? null;
}

const today = () => new Date().toISOString().slice(0, 10);

Deno.test('library functions require a signed-in user', opts, async () => {
  for (const name of ['set-shelf', 'log-read', 'delete-read']) {
    assertEquals((await call(name, {})).status, 401, name);
  }
});

Deno.test('log-read validates with Zod before the database', opts, async () => {
  const me = await signUp();
  await withWork(async (workId) => {
    const quarter = await call('log-read', { workId, status: 'finished', rating: 4.25 }, me);
    assertEquals(quarter.status, 400);
    assertEquals(quarter.body.error.issues[0].path, 'rating');

    const ratedEarly = await call('log-read', { workId, status: 'in_progress', rating: 4 }, me);
    assertEquals(ratedEarly.body.error.issues[0].path, 'rating');

    const badDate = await call('log-read', {
      workId,
      status: 'finished',
      finishedOn: '2026-02-30',
    }, me);
    assertEquals(badDate.status, 400);
  });
});

Deno.test('shelving, logging and deleting keep shelf and diary consistent', opts, async () => {
  const me = await signUp();
  await withWork(async (workId) => {
    const shelved = await call('set-shelf', { workId, status: 'want_to_read' }, me);
    assertEquals(shelved.status, 200, JSON.stringify(shelved.body));
    assertEquals(shelved.body.shelf.status, 'want_to_read');

    const started = await call(
      'log-read',
      { workId, status: 'in_progress', startedOn: today() },
      me,
    );
    assertEquals(started.status, 200, JSON.stringify(started.body));
    assertEquals(await myShelf(me, workId), 'reading');

    const again = await call('log-read', { workId, status: 'in_progress' }, me);
    assertEquals(again.status, 409);
    assertEquals(again.body.error.code, 'read_in_progress');

    const finished = await call('log-read', {
      readId: started.body.read.id,
      workId,
      status: 'finished',
      startedOn: today(),
      finishedOn: today(),
      rating: 4.5,
      review: 'Loved the tides.',
      hasSpoilers: true,
    }, me);
    assertEquals(finished.status, 200, JSON.stringify(finished.body));
    assertEquals(Number(finished.body.read.rating), 4.5);
    assertEquals(finished.body.read.has_spoilers, true);
    assertEquals(await myShelf(me, workId), 'read');

    const other = await signUp();
    const stolen = await call('delete-read', { readId: started.body.read.id }, other);
    assertEquals(stolen.status, 404);
    assertEquals(stolen.body.error.code, 'read_not_found');

    const deleted = await call('delete-read', { readId: started.body.read.id }, me);
    assertEquals(deleted.status, 200);
    assertEquals(await myShelf(me, workId), 'read', 'deleting a read keeps the shelf');

    const cleared = await call('set-shelf', { workId, status: null }, me);
    assertEquals(cleared.body.shelf, null);
    assert((await myShelf(me, workId)) === null);
  });
});
