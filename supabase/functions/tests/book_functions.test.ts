// book-search and book-resolve over HTTP. Seeded catalog rows make every request answerable
// from our own database, so these tests never reach Open Library or Google (CI also points
// OPENLIBRARY_BASE_URL at a closed port).
import { assert, assertEquals } from '@std/assert';
import postgres from 'postgres';
import { isValidIsbn13 } from '../_shared/books/isbn.ts';
import type { BookPayload } from '../_shared/books/types.ts';
import type { JSONValue } from '../_shared/db.ts';
import { call, enabled, signUp } from './_http.ts';

const DB_URL = Deno.env.get('SUPABASE_DB_URL') ?? '';
const opts = {
  ignore: !enabled || DB_URL.length === 0,
  sanitizeOps: false,
  sanitizeResources: false,
};

function randomIsbn13(): string {
  for (;;) {
    const body = `979${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`;
    for (let d = 0; d < 10; d++) if (isValidIsbn13(body + d)) return body + d;
  }
}

function payload(token: string, n: number, isbn: string, olKey: string): BookPayload {
  return {
    authority: 'primary',
    allow_fuzzy: false,
    work: {
      title: `Quillfeather ${token} volume ${n}`,
      subtitle: null,
      description: null,
      first_published_year: 2001 + n,
      default_cover_id: null,
      external_ids: [{ source: 'openlibrary', value: olKey }],
    },
    authors: [{
      name: `Test Author ${token}`,
      bio: null,
      photo_cover_id: null,
      role: 'author',
      external_ids: [],
    }],
    editions: [{
      title: null,
      isbn_13: isbn,
      isbn_10: null,
      publisher: null,
      published_date: null,
      page_count: null,
      format: null,
      language: null,
      cover_id: null,
      external_ids: [],
    }],
  };
}

// Seeds eight works (enough that search never asks the providers), runs fn, then removes them.
async function withSeededCatalog(
  fn: (seed: { token: string; workIds: string[]; olKeys: string[]; isbns: string[] }) => Promise<
    void
  >,
) {
  const sql = postgres(DB_URL, { prepare: false, max: 1, onnotice: () => {} });
  const token = crypto.randomUUID().replaceAll('-', '').slice(0, 10);
  const olKeys = Array.from({ length: 8 }, (_, i) => `OL${Date.now()}${i}W`);
  const isbns = olKeys.map(() => randomIsbn13());
  const workIds: string[] = [];
  try {
    for (let i = 0; i < 8; i++) {
      const p = payload(token, i, isbns[i], olKeys[i]);
      const [row] = await sql`select private.upsert_book(${sql.json(p as JSONValue)}) as id`;
      workIds.push(row.id);
    }
    await fn({ token, workIds, olKeys, isbns });
  } finally {
    await sql`delete from public.works where id = any(${workIds})`;
    await sql`delete from public.authors where name = ${`Test Author ${token}`}`;
    await sql.end();
  }
}

Deno.test('book functions require a signed-in user', opts, async () => {
  const search = await call('book-search', { query: 'piranesi' });
  assertEquals(search.status, 401);
  const resolve = await call('book-resolve', { ref: { source: 'openlibrary', id: 'OL1W' } });
  assertEquals(resolve.status, 401);
});

Deno.test('book functions validate input', opts, async () => {
  const me = await signUp();
  assertEquals((await call('book-search', { query: 'a' }, me)).status, 400);
  assertEquals((await call('book-search', { query: 'ok', extra: 1 }, me)).status, 400);
  const badKey = await call('book-resolve', { ref: { source: 'openlibrary', id: 'x' } }, me);
  assertEquals(badKey.status, 400);
  const badIsbn = await call('book-resolve', { ref: { source: 'isbn', id: '9781526622441' } }, me);
  assertEquals(badIsbn.status, 400);
  assertEquals(badIsbn.body.error.code, 'invalid_input');
});

Deno.test('book-search answers from the catalog', opts, async () => {
  const me = await signUp();
  await withSeededCatalog(async ({ token, workIds }) => {
    const res = await call('book-search', { query: `Quillfeather ${token}` }, me);
    assertEquals(res.status, 200, JSON.stringify(res.body));
    assertEquals(res.body.partial, false);
    const ids = res.body.results.map((r: { workId: string }) => r.workId);
    assert(workIds.every((id) => ids.includes(id)), 'every seeded work is found');
    const first = res.body.results[0];
    assertEquals(first.ref, null);
    assertEquals(first.authors, [`Test Author ${token}`]);

    const byAuthor = await call('book-search', { query: `Test Author ${token}` }, me);
    assertEquals(byAuthor.body.results.length >= 8, true);
  });
});

Deno.test('book-search finds a catalog book by ISBN, hyphens and all', opts, async () => {
  const me = await signUp();
  await withSeededCatalog(async ({ workIds, isbns }) => {
    const hyphenated = `${isbns[3].slice(0, 3)}-${isbns[3].slice(3)}`;
    const res = await call('book-search', { query: hyphenated }, me);
    assertEquals(res.status, 200, JSON.stringify(res.body));
    assertEquals(res.body.results[0].workId, workIds[3]);
  });
});

Deno.test('book-resolve returns the cached work for an OL key or ISBN', opts, async () => {
  const me = await signUp();
  await withSeededCatalog(async ({ workIds, olKeys, isbns }) => {
    const byKey = await call('book-resolve', { ref: { source: 'openlibrary', id: olKeys[2] } }, me);
    assertEquals(byKey.status, 200, JSON.stringify(byKey.body));
    assertEquals(byKey.body.workId, workIds[2]);
    const byIsbn = await call('book-resolve', { ref: { source: 'isbn', id: isbns[5] } }, me);
    assertEquals(byIsbn.body.workId, workIds[5]);
  });
});
