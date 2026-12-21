// The import function over HTTP: input checks, a whole import (ISBN match, title and author
// match, no match), no feed events, finishing, cancelling and other people's imports. Books are
// seeded into the catalog, so the matches never reach Open Library. The unmatched row does
// search Open Library: locally it is not found, in CI (closed port) the import pauses.
import { assert, assertEquals } from '@std/assert';
import postgres from 'postgres';
import { isValidIsbn13 } from '../_shared/books/isbn.ts';
import type { BookPayload } from '../_shared/books/types.ts';
import type { JSONValue } from '../_shared/db.ts';
import type { ImportProgress, ImportRow } from '../_shared/schemas/import.ts';
import { call, enabled, type Session, signUp } from './_http.ts';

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

function book(title: string, author: string, isbn: string): BookPayload {
  return {
    authority: 'primary',
    allow_fuzzy: false,
    work: {
      title,
      subtitle: null,
      description: null,
      first_published_year: 2001,
      default_cover_id: null,
      external_ids: [{
        source: 'openlibrary',
        value: `OL${Date.now()}${Math.floor(Math.random() * 1e6)}W`,
      }],
    },
    authors: [{ name: author, bio: null, photo_cover_id: null, role: 'author', external_ids: [] }],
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

const finished = (finishedOn: string, rating: number | null, review: string | null = null) => ({
  status: 'finished' as const,
  startedOn: null,
  finishedOn,
  rating,
  review,
  hasSpoilers: false,
  isReread: false,
});

async function runToEnd(importId: string, me: Session): Promise<ImportProgress> {
  for (let i = 0; i < 10; i++) {
    const res = await call('import', { action: 'process', importId }, me);
    assertEquals(res.status, 200, JSON.stringify(res.body));
    const p = res.body as ImportProgress;
    if (p.status !== 'running' || p.paused) return p;
  }
  throw new Error('the import never finished');
}

Deno.test('import requires a signed-in user and valid rows', opts, async () => {
  assertEquals(
    (await call('import', { action: 'start', source: 'goodreads', total: 1 })).status,
    401,
  );
  const me = await signUp();
  const bad = [
    { action: 'start', source: 'librarything', total: 1 },
    { action: 'start', source: 'goodreads', total: 5001 },
    { action: 'add', importId: crypto.randomUUID(), rows: [] },
    {
      action: 'add',
      importId: crypto.randomUUID(),
      rows: [{ position: 0, title: 'x', author: null, isbn13: '123', shelf: 'read', reads: [] }],
    },
    {
      action: 'add',
      importId: crypto.randomUUID(),
      rows: [{
        position: 0,
        title: 'x',
        author: null,
        isbn13: null,
        shelf: 'reading',
        reads: [{ ...finished('2024-01-01', 4), status: 'in_progress' }],
      }],
    },
  ];
  for (const body of bad) {
    const res = await call('import', body, me);
    assertEquals(res.status, 400, JSON.stringify(body));
    assertEquals(res.body.error.code, 'invalid_input');
  }
});

Deno.test(
  'an import finds books by ISBN and by title and author, without feed events',
  opts,
  async () => {
    const sql = postgres(DB_URL, { prepare: false, max: 1, onnotice: () => {} });
    const token = crypto.randomUUID().replaceAll('-', '').slice(0, 8);
    const author = `Importa Author${token}`;
    const isbns = [randomIsbn13(), randomIsbn13()];
    const titles = [`Lanternfall ${token}`, `Mirrorwood ${token}`];
    const workIds: string[] = [];
    try {
      for (let i = 0; i < 2; i++) {
        const p = book(titles[i], author, isbns[i]);
        const [row] = await sql`select private.upsert_book(${sql.json(p as JSONValue)}) as id`;
        workIds.push(row.id);
      }
      const me = await signUp();
      const start = await call('import', { action: 'start', source: 'goodreads', total: 3 }, me);
      assertEquals(start.status, 200, JSON.stringify(start.body));
      const { importId } = start.body;

      const rows: ImportRow[] = [
        {
          position: 0,
          title: 'A different title on the export',
          author: null,
          isbn13: isbns[0],
          shelf: 'read',
          reads: [finished('2024-03-01', 4.5, 'Glowing.')],
        },
        {
          position: 1,
          title: `${titles[1]} (Mirror Saga, #1)`,
          author,
          isbn13: null,
          shelf: 'want_to_read',
          reads: [],
        },
        {
          position: 2,
          title: `Nonexistent Volume ${token}`,
          author: 'Nobody Atall',
          isbn13: null,
          shelf: 'read',
          reads: [],
        },
      ];
      const add = await call('import', { action: 'add', importId, rows }, me);
      assertEquals(add.body, { added: 3 });

      const result = await runToEnd(importId, me);
      assertEquals(result.counts.imported, 2, JSON.stringify(result));
      if (result.paused) {
        assertEquals(result.counts.pending, 1, 'a provider outage leaves the row waiting');
        assertEquals(result.status, 'running');
      } else {
        assertEquals(result.counts.not_found, 1);
        assertEquals(result.status, 'done');
      }

      const shelves = await sql<{ work_id: string; status: string }[]>`
      select work_id, status::text from public.shelf_entries where user_id = ${me.userId}
      order by status`;
      assertEquals([...shelves], [
        { work_id: workIds[0], status: 'read' },
        { work_id: workIds[1], status: 'want_to_read' },
      ]);
      const [read] = await sql`
      select rating::float, review, finished_on::text from public.reads where user_id = ${me.userId}`;
      assertEquals(read, { rating: 4.5, review: 'Glowing.', finished_on: '2024-03-01' });
      const [{ n }] =
        await sql`select count(*)::int as n from public.feed_events where actor_id = ${me.userId}`;
      assertEquals(n, 0, 'imported history makes no feed events');

      if (result.status === 'done') {
        const late = await call('import', { action: 'add', importId, rows: [rows[0]] }, me);
        assertEquals(late.status, 409);
        assertEquals(late.body.error.code, 'import_finished');
      }
    } finally {
      await sql`delete from public.works where id = any(${workIds})`;
      await sql`delete from public.authors where name = ${author}`;
      await sql.end();
    }
  },
);

Deno.test('an import can be cancelled, and only its owner can touch it', opts, async () => {
  const [me, other] = await Promise.all([signUp(), signUp()]);
  const { importId } =
    (await call('import', { action: 'start', source: 'storygraph', total: 2 }, me)).body;
  await call('import', {
    action: 'add',
    importId,
    rows: [{ position: 0, title: 'Waiting', author: null, isbn13: null, shelf: 'read', reads: [] }],
  }, me);

  const theirs = await call('import', { action: 'process', importId }, other);
  assertEquals(theirs.status, 404);
  assertEquals(theirs.body.error.code, 'import_not_found');

  const cancelled = await call('import', { action: 'cancel', importId }, me);
  assertEquals(cancelled.status, 200, JSON.stringify(cancelled.body));
  assertEquals(cancelled.body.status, 'cancelled');
  assertEquals(cancelled.body.counts.skipped, 1);
  assert((await call('import', { action: 'cancel', importId }, me)).status === 409, 'only once');
});

Deno.test('two starts at once leave one running import, without an error', opts, async () => {
  const me = await signUp();
  const [a, b] = await Promise.all([
    call('import', { action: 'start', source: 'goodreads', total: 1 }, me),
    call('import', { action: 'start', source: 'goodreads', total: 1 }, me),
  ]);
  assertEquals([a.status, b.status], [200, 200], JSON.stringify([a.body, b.body]));
  const sql = postgres(DB_URL, { prepare: false, max: 1, onnotice: () => {} });
  try {
    const rows = await sql`select status::text from public.imports where user_id = ${me.userId}`;
    assertEquals(rows.map((r) => r.status).sort(), ['cancelled', 'running']);
  } finally {
    await sql.end();
  }
});
