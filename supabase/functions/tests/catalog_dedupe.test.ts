// The dedupe promise from docs/PLAN.md: the same book arriving through Open Library, Google and
// an ISBN lookup becomes one work. Real normalizer output from recorded fixtures goes through
// private.upsert_book on the local database, inside a transaction that is rolled back.
import { assertEquals, assertNotEquals } from '@std/assert';
import postgres from 'postgres';
import { googleVolumeToPayload } from '../_shared/books/google.ts';
import { olEditionWorkKey, olWorkToPayload } from '../_shared/books/openlibrary.ts';
import type { BookPayload } from '../_shared/books/types.ts';
import type { JSONValue } from '../_shared/db.ts';

const DB_URL = Deno.env.get('SUPABASE_DB_URL') ?? '';

const fixture = (path: string) =>
  JSON.parse(Deno.readTextFileSync(new URL(`./fixtures/${path}`, import.meta.url)));

class Rollback extends Error {}

Deno.test({
  name: 'OL, Google and ISBN arrivals of one book become one work',
  ignore: DB_URL.length === 0,
  sanitizeResources: false,
  sanitizeOps: false,
  fn: async () => {
    const sql = postgres(DB_URL, { prepare: false, max: 1, onnotice: () => {} });
    const olPayload = olWorkToPayload(
      fixture('openlibrary/work-OL20893680W.json'),
      fixture('openlibrary/editions-OL20893680W.json').entries,
      [fixture('openlibrary/author-OL1387961A.json')],
    )!;
    const google = fixture('google/search-piranesi.json');
    const googleSameIsbn = googleVolumeToPayload(google.items[0])!;
    const googleNewIsbn = googleVolumeToPayload(google.items[1])!;
    const isbnWorkKey = olEditionWorkKey(fixture('openlibrary/isbn-9781526622440.json'));

    try {
      await sql.begin(async (tx) => {
        const upsert = async (p: BookPayload) =>
          (await tx`select private.upsert_book(${tx.json(p as JSONValue)}) as id`)[0].id;
        const count = async () =>
          Number(
            (await tx`select count(*) as n from public.works w
              join public.book_external_ids e on e.work_id = w.id
              where e.source = 'openlibrary' and e.value = 'OL20893680W'`)[0].n,
          );

        // Google first (as if someone found it there), then Open Library, then the fuzzy one.
        const fromGoogle = await upsert(googleSameIsbn);
        const fromOl = await upsert(olPayload);
        assertEquals(fromOl, fromGoogle, 'Open Library matched the Google work by ISBN');
        assertEquals(isbnWorkKey, 'OL20893680W', 'the ISBN lookup points at the same OL work');
        const fromFuzzy = await upsert(googleNewIsbn);
        assertEquals(fromFuzzy, fromOl, 'unseen ISBN, same title + author: same work');
        assertEquals(await count(), 1);

        const [work] = await tx`select title, description, match_confidence
                                from public.works where id = ${fromOl}`;
        assertEquals(work.title, 'Piranesi');
        assertNotEquals(work.description, null, 'Open Library description is kept');
        assertEquals(work.match_confidence, 'fuzzy');

        const [{ n: editions }] = await tx`select count(*)::int as n from public.editions
                                           where work_id = ${fromOl}`;
        assertEquals(editions, olPayload.editions.length + 1, 'OL editions + the new paperback');
        throw new Rollback();
      });
    } catch (err) {
      if (!(err instanceof Rollback)) throw err;
    } finally {
      await sql.end();
    }
  },
});
