// set-cover over HTTP, and the user_cover_id computed field through the REST API.
import { assertEquals } from '@std/assert';
import postgres from 'postgres';
import { API_URL, call, enabled, PUBLISHABLE_KEY, type Session, signUp } from './_http.ts';

const DB_URL = Deno.env.get('SUPABASE_DB_URL') ?? '';
const opts = {
  ignore: !enabled || DB_URL.length === 0,
  sanitizeOps: false,
  sanitizeResources: false,
};

type Book = { workId: string; penguin: string; elsewhere: string };

async function withBook(fn: (book: Book) => Promise<void>) {
  const sql = postgres(DB_URL, { prepare: false, max: 1, onnotice: () => {} });
  const [work] = await sql`insert into public.works (title, default_cover_id)
                           values ('Cover Test Book', 'default-cover') returning id`;
  const [other] = await sql`insert into public.works (title) values ('Other Book') returning id`;
  const [penguin] = await sql`insert into public.editions (work_id, cover_id)
                              values (${work.id}, 'penguin-cover') returning id`;
  const [elsewhere] = await sql`insert into public.editions (work_id, cover_id)
                                values (${other.id}, 'other-cover') returning id`;
  try {
    await fn({ workId: work.id, penguin: penguin.id, elsewhere: elsewhere.id });
  } finally {
    await sql`delete from public.works where id in (${work.id}, ${other.id})`;
    await sql.end();
  }
}

// The owner's cover for the book, read the way the app reads a shelf (as `viewer`).
async function coverOnShelf(owner: Session, workId: string, viewer?: Session) {
  const res = await fetch(
    `${API_URL}/rest/v1/shelf_entries?select=cover:user_cover_id&user_id=eq.${owner.userId}` +
      `&work_id=eq.${workId}`,
    {
      headers: {
        apikey: PUBLISHABLE_KEY,
        authorization: `Bearer ${viewer?.accessToken ?? PUBLISHABLE_KEY}`,
      },
    },
  );
  assertEquals(res.status, 200, await res.clone().text());
  const rows = await res.json();
  return rows[0]?.cover ?? null;
}

Deno.test('set-cover requires a signed-in user and valid input', opts, async () => {
  assertEquals((await call('set-cover', {})).status, 401);
  const me = await signUp();
  const bad = await call('set-cover', { workId: 'nope', editionId: null }, me);
  assertEquals(bad.status, 400);
  const missing = await call('set-cover', { workId: crypto.randomUUID() }, me);
  assertEquals(missing.status, 400, 'editionId is required (null for the default)');
});

Deno.test('choosing a cover shows it to everyone who can see the shelf', opts, async () => {
  const me = await signUp();
  const friend = await signUp();
  await withBook(async ({ workId, penguin, elsewhere }) => {
    const unshelved = await call('set-cover', { workId, editionId: penguin }, me);
    assertEquals(unshelved.status, 409);
    assertEquals(unshelved.body.error.code, 'book_not_shelved');

    assertEquals((await call('set-shelf', { workId, status: 'read' }, me)).status, 200);
    assertEquals(await coverOnShelf(me, workId, me), 'default-cover');

    const chosen = await call('set-cover', { workId, editionId: penguin }, me);
    assertEquals(chosen.status, 200);
    assertEquals(chosen.body.shelf.cover_edition_id, penguin);
    assertEquals(chosen.body.shelf.edition_id, null, 'your copy is unchanged');
    assertEquals(await coverOnShelf(me, workId, me), 'penguin-cover');
    assertEquals(await coverOnShelf(me, workId, friend), 'penguin-cover');
    assertEquals(await coverOnShelf(me, workId), 'penguin-cover', 'signed out too');

    const wrong = await call('set-cover', { workId, editionId: elsewhere }, me);
    assertEquals(wrong.status, 400);

    assertEquals((await call('set-cover', { workId, editionId: null }, me)).status, 200);
    assertEquals(await coverOnShelf(me, workId, me), 'default-cover');
  });
});
