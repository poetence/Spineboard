// Google Books → our shapes. Google is gap-fill only (docs/PLAN.md §2.3): its terms limit
// caching, so we never persist its descriptions or cover images. A Google-only book is stored
// with its identifiers, title, authors and edition facts, and allow_fuzzy so it can attach to
// an existing work with the same title and primary author.
import { GOOGLE_VOLUME_ID } from './ids.ts';
import { isValidIsbn10, normalizeIsbn } from './isbn.ts';
import { clip, parseYear, positiveIntOrNull } from './text.ts';
import type { BookPayload, SearchResult } from './types.ts';

type VolumeInfo = {
  title?: string;
  subtitle?: string;
  authors?: string[];
  publisher?: string;
  publishedDate?: string;
  industryIdentifiers?: { type?: string; identifier?: string }[];
  pageCount?: number;
  language?: string;
  imageLinks?: { thumbnail?: string; smallThumbnail?: string };
};

type Volume = { id?: string; volumeInfo?: VolumeInfo };

function identifiers(info: VolumeInfo): { isbn13: string | null; isbn10: string | null } {
  const ids = Array.isArray(info.industryIdentifiers) ? info.industryIdentifiers : [];
  const raw = ids
    .filter((i) => i.type === 'ISBN_13' || i.type === 'ISBN_10')
    .map((i) => i.identifier ?? '');
  const isbn13 = raw.map(normalizeIsbn).find((i): i is string => !!i) ?? null;
  const isbn10 = ids
    .filter((i) => i.type === 'ISBN_10')
    .map((i) => (i.identifier ?? '').toUpperCase())
    .find(isValidIsbn10) ?? null;
  return { isbn13, isbn10 };
}

function authorsOf(info: VolumeInfo): string[] {
  const names = (Array.isArray(info.authors) ? info.authors : [])
    .map((a) => clip(a, 300))
    .filter((a): a is string => !!a);
  return [...new Set(names)].slice(0, 5);
}

function httpsThumbnail(info: VolumeInfo): string | null {
  const url = info.imageLinks?.thumbnail ?? info.imageLinks?.smallThumbnail;
  if (typeof url !== 'string' || !/^https?:\/\/[^\s]+$/.test(url)) return null;
  return url.replace(/^http:/, 'https:');
}

export type GoogleSearchHit = SearchResult & { isbn13s: string[] };

export function googleSearchToHits(json: unknown): GoogleSearchHit[] {
  const items = (json as { items?: Volume[] })?.items;
  if (!Array.isArray(items)) return [];
  const hits: GoogleSearchHit[] = [];
  for (const item of items) {
    const info = item.volumeInfo ?? {};
    const title = clip(info.title, 500);
    if (!item.id || !GOOGLE_VOLUME_ID.test(item.id) || !title) continue;
    const { isbn13 } = identifiers(info);
    const thumbnail = httpsThumbnail(info);
    hits.push({
      workId: null,
      ref: { source: 'google', id: item.id },
      title,
      subtitle: clip(info.subtitle, 500),
      authors: authorsOf(info),
      year: parseYear(info.publishedDate),
      cover: thumbnail ? { kind: 'url', url: thumbnail } : null,
      isbn13s: isbn13 ? [isbn13] : [],
    });
  }
  return hits;
}

export function googleVolumeIsbn13(json: unknown): string | null {
  return identifiers((json as Volume)?.volumeInfo ?? {}).isbn13;
}

export function googleVolumeToPayload(json: unknown): BookPayload | null {
  const volume = json as Volume;
  const info = volume?.volumeInfo ?? {};
  const title = clip(info.title, 500);
  if (!volume?.id || !GOOGLE_VOLUME_ID.test(volume.id) || !title) return null;
  const { isbn13, isbn10 } = identifiers(info);
  return {
    authority: 'gapfill',
    allow_fuzzy: true,
    work: {
      title,
      subtitle: clip(info.subtitle, 500),
      description: null, // not persisted: Google's terms
      first_published_year: parseYear(info.publishedDate),
      default_cover_id: null, // Google images aren't stored; the app draws a typographic cover
      external_ids: [],
    },
    authors: authorsOf(info).map((name) => ({
      name,
      bio: null,
      photo_cover_id: null,
      role: 'author' as const,
      external_ids: [],
    })),
    editions: [
      {
        title,
        isbn_13: isbn13,
        isbn_10: isbn10,
        publisher: clip(info.publisher, 300),
        published_date: clip(info.publishedDate, 40),
        page_count: positiveIntOrNull(info.pageCount),
        format: null,
        language: clip(info.language, 20),
        cover_id: null,
        external_ids: [{ source: 'google', value: volume.id }],
      },
    ],
  };
}
