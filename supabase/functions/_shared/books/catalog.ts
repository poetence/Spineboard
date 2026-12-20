// Search and resolve (docs/PLAN.md §2.3). Deno only.
//
// search: our catalog first; if it has few matches, Open Library, then Google as gap-fill.
//         Provider results are never stored here.
// resolve: turn a provider reference into one of our works, fetching and upserting the book
//          when we don't have it or its metadata is more than 30 days old.
import { asCatalog, type CatalogTx, type JSONValue } from '../db.ts';
import { AppError } from '../http.ts';
import { googleSearchToHits, googleVolumeIsbn13, googleVolumeToPayload } from './google.ts';
import { looksLikeIsbn, normalizeIsbn } from './isbn.ts';
import {
  olAuthorKeys,
  olEditionWorkKey,
  olRedirectTarget,
  olSearchToHits,
  olWorkToPayload,
} from './openlibrary.ts';
import { googleBooks, openLibrary } from './providers.ts';
import { clip, parseYear } from './text.ts';
import type { BookPayload, BookSearchResponse, ResolveRef, SearchResult } from './types.ts';

const REFRESH_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
const LOCAL_ENOUGH = 8; // with this many catalog matches, skip the providers
const MAX_RESULTS = 30;

// ---------------------------------------------------------------------------------------------
// Search

type CatalogRow = {
  work_id: string;
  title: string;
  subtitle: string | null;
  authors: string[];
  first_published_year: number | null;
  cover_id: string | null;
  openlibrary_id: string | null;
  isbn13s: string[];
};

function rowToResult(row: CatalogRow): SearchResult {
  return {
    workId: row.work_id,
    ref: null,
    title: row.title,
    subtitle: row.subtitle,
    authors: row.authors,
    year: row.first_published_year,
    cover: row.cover_id ? { kind: 'openlibrary', id: row.cover_id } : null,
  };
}

function strip<T extends SearchResult & { isbn13s: string[] }>(hit: T): SearchResult {
  const { isbn13s: _ignored, ...result } = hit;
  return result;
}

function titleAuthorKey(title: string, authors: string[]): string {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return `${norm(title)}|${norm(authors[0] ?? '')}`;
}

async function searchIsbn(isbn: string): Promise<BookSearchResponse> {
  const rows = await asCatalog((tx) =>
    tx<CatalogRow[]>`select * from private.search_catalog(${isbn}, 5)`
  );
  if (rows.length > 0) return { results: rows.map(rowToResult), partial: false };
  const edition = (await openLibrary.isbn(isbn)) as
    | { title?: string; publish_date?: string; covers?: number[] }
    | null;
  if (edition && olEditionWorkKey(edition)) {
    const title = clip(edition.title, 500);
    if (title) {
      const cover = edition.covers?.find((c) => c > 0);
      return {
        results: [{
          workId: null,
          ref: { source: 'isbn', id: isbn },
          title,
          subtitle: null,
          authors: [],
          year: parseYear(edition.publish_date),
          cover: cover ? { kind: 'openlibrary', id: String(cover) } : null,
        }],
        partial: false,
      };
    }
  }
  const volume = await googleBooks.byIsbn(isbn);
  const hits = volume ? googleSearchToHits({ items: [volume] }) : [];
  return {
    results: hits.map((h) => ({ ...strip(h), ref: { source: 'isbn' as const, id: isbn } })),
    partial: false,
  };
}

export async function searchBooks(query: string): Promise<BookSearchResponse> {
  if (looksLikeIsbn(query)) return await searchIsbn(normalizeIsbn(query)!);

  const rows = await asCatalog((tx) =>
    tx<CatalogRow[]>`select * from private.search_catalog(${query}, 20)`
  );
  const results: SearchResult[] = rows.map(rowToResult);
  if (rows.length >= LOCAL_ENOUGH) return { results, partial: false };

  const knownOl = new Set(rows.map((r) => r.openlibrary_id).filter(Boolean));
  const knownIsbns = new Set(rows.flatMap((r) => r.isbn13s));
  const knownTitles = new Set(rows.map((r) => titleAuthorKey(r.title, r.authors)));
  let partial = false;

  let olCount = 0;
  try {
    for (const hit of olSearchToHits(await openLibrary.search(query))) {
      if (hit.ref?.source === 'openlibrary' && knownOl.has(hit.ref.id)) continue;
      if (hit.isbn13s.some((i) => knownIsbns.has(i))) continue;
      hit.isbn13s.forEach((i) => knownIsbns.add(i));
      knownTitles.add(titleAuthorKey(hit.title, hit.authors));
      results.push(strip(hit));
      olCount++;
    }
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    partial = true;
  }

  if (googleBooks.enabled() && olCount < 5) {
    try {
      for (const hit of googleSearchToHits(await googleBooks.search(query))) {
        if (hit.isbn13s.some((i) => knownIsbns.has(i))) continue;
        const key = titleAuthorKey(hit.title, hit.authors);
        if (knownTitles.has(key)) continue;
        knownTitles.add(key);
        results.push(strip(hit));
      }
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      partial = true;
    }
  }

  return { results: results.slice(0, MAX_RESULTS), partial };
}

// ---------------------------------------------------------------------------------------------
// Resolve

type Cached = { work_id: string; metadata_refreshed_at: Date | null };

async function findCached(tx: CatalogTx, ref: ResolveRef): Promise<Cached | null> {
  const rows = ref.source === 'openlibrary'
    ? await tx<Cached[]>`
        select w.id as work_id, w.metadata_refreshed_at
        from public.book_external_ids ext join public.works w on w.id = ext.work_id
        where ext.source = 'openlibrary' and ext.kind = 'work' and ext.value = ${ref.id}`
    : ref.source === 'google'
    ? await tx<Cached[]>`
        select w.id as work_id, w.metadata_refreshed_at
        from public.book_external_ids ext
        join public.editions ed on ed.id = ext.edition_id
        join public.works w on w.id = ed.work_id
        where ext.source = 'google' and ext.kind = 'edition' and ext.value = ${ref.id}`
    : await tx<Cached[]>`
        select w.id as work_id, w.metadata_refreshed_at
        from public.editions ed join public.works w on w.id = ed.work_id
        where ed.isbn_13 = ${ref.id}`;
  return rows[0] ?? null;
}

function isFresh(cached: Cached): boolean {
  return cached.metadata_refreshed_at !== null &&
    Date.now() - new Date(cached.metadata_refreshed_at).getTime() < REFRESH_AFTER_MS;
}

async function upsert(payload: BookPayload): Promise<string> {
  const [row] = await asCatalog((tx) =>
    tx<{ id: string }[]>`select private.upsert_book(${tx.json(payload as JSONValue)}) as id`
  );
  return row.id;
}

async function fetchOpenLibraryWork(key: string): Promise<BookPayload | null> {
  let work = await openLibrary.work(key);
  const redirect = olRedirectTarget(work);
  if (redirect) work = await openLibrary.work(redirect);
  if (!work) return null;
  const workKey = (work as { key?: string }).key?.split('/').pop() ?? key;
  const [editions, authors] = await Promise.all([
    openLibrary.editions(workKey),
    Promise.all(olAuthorKeys(work).map((k) => openLibrary.author(k))),
  ]);
  const entries = (editions as { entries?: unknown[] } | null)?.entries ?? [];
  return olWorkToPayload(
    work as Parameters<typeof olWorkToPayload>[0],
    entries as Parameters<typeof olWorkToPayload>[1],
    authors.filter((a) => a !== null) as Parameters<typeof olWorkToPayload>[2],
  );
}

async function resolveFromProviders(ref: ResolveRef): Promise<string | null> {
  if (ref.source === 'openlibrary') {
    const payload = await fetchOpenLibraryWork(ref.id);
    return payload ? await upsert(payload) : null;
  }

  if (ref.source === 'isbn') {
    const workKey = olEditionWorkKey(await openLibrary.isbn(ref.id));
    if (workKey) {
      const payload = await fetchOpenLibraryWork(workKey);
      if (payload) return await upsert(payload);
    }
    const volume = await googleBooks.byIsbn(ref.id);
    const payload = volume ? googleVolumeToPayload(volume) : null;
    return payload ? await upsert(payload) : null;
  }

  // Google: prefer the Open Library work with the same ISBN, then attach the volume to it.
  const volume = await googleBooks.volume(ref.id);
  if (!volume) return null;
  const isbn = googleVolumeIsbn13(volume);
  if (isbn) {
    const workKey = olEditionWorkKey(await openLibrary.isbn(isbn));
    const olPayload = workKey ? await fetchOpenLibraryWork(workKey) : null;
    if (olPayload) await upsert(olPayload);
  }
  const payload = googleVolumeToPayload(volume);
  return payload ? await upsert(payload) : null;
}

export async function resolveBook(ref: ResolveRef): Promise<string> {
  const cached = await asCatalog((tx) => findCached(tx, ref));
  if (cached && isFresh(cached)) return cached.work_id;
  try {
    const workId = await resolveFromProviders(ref);
    if (workId) return workId;
  } catch (err) {
    // A stale copy beats an error when a provider is down.
    if (cached && err instanceof AppError) return cached.work_id;
    throw err;
  }
  if (cached) return cached.work_id;
  throw new AppError('book_not_found');
}
