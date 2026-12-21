// Finding the book for an imported row. Deno only.
//
// 1. Its ISBN, through resolve (our catalog, then Open Library, then Google).
// 2. Otherwise (no ISBN, or an ISBN nobody knows): title and author, in our catalog first, then
//    Open Library search, keeping only a strict match (match.ts).
// Returns null when there is no confident match. Throws AppError('upstream_unavailable') when
// a provider is down, so the row can be tried again later instead of being marked not found.
import { asCatalog } from '../db.ts';
import { AppError } from '../http.ts';
import { resolveBook } from './catalog.ts';
import { cleanTitle, pickMatch } from './match.ts';
import { olSearchToHits } from './openlibrary.ts';
import { openLibrary } from './providers.ts';
import type { ResolveRef } from './types.ts';

export type FindRow = { title: string; author: string | null; isbn13: string | null };

async function resolveOrNull(ref: ResolveRef): Promise<string | null> {
  try {
    return await resolveBook(ref);
  } catch (err) {
    if (err instanceof AppError && err.code === 'book_not_found') return null;
    throw err;
  }
}

export async function findWorkFor(row: FindRow): Promise<string | null> {
  if (row.isbn13) {
    const workId = await resolveOrNull({ source: 'isbn', id: row.isbn13 });
    if (workId) return workId;
  }

  const query = [cleanTitle(row.title), row.author].filter(Boolean).join(' ');
  const local = await asCatalog((tx) =>
    tx<{ work_id: string; title: string; subtitle: string | null; authors: string[] }[]>`
      select work_id, title, subtitle, authors from private.search_catalog(${query}, 10)`
  );
  const known = pickMatch(
    row,
    local.map((r) => ({ id: r.work_id, title: r.title, subtitle: r.subtitle, authors: r.authors })),
  );
  if (known) return known.id;

  const hits = olSearchToHits(await openLibrary.search(query, 10));
  const found = pickMatch(
    row,
    hits.flatMap((h) =>
      h.ref ? [{ id: h.ref, title: h.title, subtitle: h.subtitle, authors: h.authors }] : []
    ),
  );
  return found ? await resolveOrNull(found.id) : null;
}
