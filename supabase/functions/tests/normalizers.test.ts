// Provider normalizers against recorded responses (tests/fixtures). No network.
import { assert, assertEquals } from '@std/assert';
import { googleSearchToHits, googleVolumeToPayload } from '../_shared/books/google.ts';
import { isValidIsbn13 } from '../_shared/books/isbn.ts';
import {
  mapFormat,
  olAuthorKeys,
  olEditionWorkKey,
  olRedirectTarget,
  olSearchToHits,
  olWorkToPayload,
} from '../_shared/books/openlibrary.ts';
import { cleanDescription, parseYear } from '../_shared/books/text.ts';

const fixture = (path: string) =>
  JSON.parse(Deno.readTextFileSync(new URL(`./fixtures/${path}`, import.meta.url)));

const olSearch = fixture('openlibrary/search-piranesi.json');
const olWork = fixture('openlibrary/work-OL20893680W.json');
const olEditions = fixture('openlibrary/editions-OL20893680W.json');
const olAuthor = fixture('openlibrary/author-OL1387961A.json');
const olIsbn = fixture('openlibrary/isbn-9781526622440.json');
const googleSearch = fixture('google/search-piranesi.json');

Deno.test('Open Library search → hits', () => {
  const hits = olSearchToHits(olSearch);
  assertEquals(hits.length, olSearch.docs.length);
  const [first] = hits;
  assertEquals(first.ref, { source: 'openlibrary', id: 'OL20893680W' });
  assertEquals(first.title, 'Piranesi');
  assertEquals(first.authors, ['Susanna Clarke']);
  assertEquals(first.year, 2020);
  assertEquals(first.cover, { kind: 'openlibrary', id: '10226290' });
  assertEquals(first.workId, null);
  assert(first.isbn13s.length > 0 && first.isbn13s.every(isValidIsbn13));
  assert(hits.some((h) => h.cover === null), 'docs without cover_i have no cover');
});

Deno.test('Open Library search dedupes repeated author names', () => {
  const [hit] = olSearchToHits({
    docs: [{
      key: '/works/OL1W',
      title: 'Piranesi',
      author_name: ['Henri Focillon', 'Henri Focillon'],
    }],
  });
  assertEquals(hit.authors, ['Henri Focillon']);
});

Deno.test('Open Library search tolerates junk', () => {
  assertEquals(olSearchToHits(null), []);
  assertEquals(olSearchToHits({ docs: [{ key: '/authors/OL1A', title: 'x' }, {}] }), []);
});

Deno.test('Open Library work + editions + author → payload', () => {
  const payload = olWorkToPayload(olWork, olEditions.entries, [olAuthor])!;
  assertEquals(payload.authority, 'primary');
  assertEquals(payload.work.title, 'Piranesi');
  assertEquals(payload.work.external_ids, [{ source: 'openlibrary', value: 'OL20893680W' }]);
  assertEquals(payload.work.default_cover_id, '10226290');
  assertEquals(payload.work.first_published_year, 2020); // earliest edition year
  const description = payload.work.description!;
  assert(description.startsWith('From the New York Times bestselling author'), description);
  assert(!description.includes('*') && !description.includes('[1]'), 'markup is stripped');

  assertEquals(payload.authors.length, 1);
  assertEquals(payload.authors[0].name, 'Susanna Clarke');
  assertEquals(payload.authors[0].photo_cover_id, '7284260');
  assertEquals(payload.authors[0].external_ids, [{ source: 'openlibrary', value: 'OL1387961A' }]);
  assert(!payload.authors[0].bio!.includes('*'));

  const isbns = payload.editions.map((e) => e.isbn_13).filter((i) => i !== null);
  assertEquals(new Set(isbns).size, isbns.length, 'no repeated ISBN-13s');
  assert(isbns.every((i) => isValidIsbn13(i!)));
  assert(payload.editions.every((e) => e.external_ids[0].source === 'openlibrary'));
  assert(payload.editions.some((e) => e.format === 'audiobook'));
  assert(payload.editions.some((e) => e.format === 'ebook'));
  assert(payload.editions.some((e) => e.isbn_13 === '9781526622440'));
  assert(payload.editions.every((e) =>
    e.language === null || e.language === 'eng' ||
    /^[a-z]{3}$/.test(e.language)
  ));
});

Deno.test('Open Library helpers', () => {
  assertEquals(olEditionWorkKey(olIsbn), 'OL20893680W');
  assertEquals(olAuthorKeys(olWork), ['OL1387961A']);
  assertEquals(
    olRedirectTarget({ type: { key: '/type/redirect' }, location: '/works/OL1W' }),
    'OL1W',
  );
  assertEquals(olRedirectTarget(olWork), null);
  assertEquals(mapFormat('eAudiobook'), 'audiobook');
  assertEquals(mapFormat('Trade paperback'), 'paperback');
  assertEquals(mapFormat('Hardcover'), 'hardcover');
  assertEquals(mapFormat('Kindle Edition'), 'ebook');
  assertEquals(mapFormat('library binding'), 'other');
  assertEquals(mapFormat(undefined), null);
});

Deno.test('text helpers', () => {
  assertEquals(parseYear('Sep 15, 2020'), 2020);
  assertEquals(parseYear('09.05.2022'), 2022);
  assertEquals(parseYear('n.d.'), null);
  assertEquals(
    cleanDescription('A *strange* [house][1].\r\n\r\n----------\r\nAlso in: X\n[1]: https://x'),
    'A strange house.',
  );
  assertEquals(
    cleanDescription('Said:\n\n> One of my favorite novels.\n>more'),
    'Said:\n\nOne of my favorite novels.\nmore',
  );
});

Deno.test('Google search → hits (thumbnails upgraded to https, junk skipped)', () => {
  const hits = googleSearchToHits(googleSearch);
  assertEquals(hits.map((h) => h.ref), [
    { source: 'google', id: 'gvolPiranesiHB' },
    { source: 'google', id: 'gvolPiranesiPB' },
  ]);
  assertEquals(hits[0].cover, {
    kind: 'url',
    url: 'https://books.google.com/books/content?id=gvolPiranesiHB&zoom=1',
  });
  assertEquals(hits[0].isbn13s, ['9781526622440']);
  assertEquals(hits[1].isbn13s, ['9780000000002']);
  assertEquals(hits[1].cover, null);
});

Deno.test('Google volume → gap-fill payload that stores no description or image', () => {
  const payload = googleVolumeToPayload(googleSearch.items[0])!;
  assertEquals(payload.authority, 'gapfill');
  assertEquals(payload.allow_fuzzy, true);
  assertEquals(payload.work.description, null);
  assertEquals(payload.work.default_cover_id, null);
  assertEquals(payload.authors.map((a) => a.name), ['Susanna Clarke']);
  assertEquals(payload.editions[0].isbn_13, '9781526622440');
  assertEquals(payload.editions[0].isbn_10, '1526622440');
  assertEquals(payload.editions[0].external_ids, [{ source: 'google', value: 'gvolPiranesiHB' }]);
  assertEquals(googleVolumeToPayload(googleSearch.items[2]), null);
});
