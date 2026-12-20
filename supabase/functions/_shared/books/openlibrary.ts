// Open Library → our shapes. Pure functions over the JSON Open Library returns, unit-tested
// against recorded responses in supabase/functions/tests/fixtures/openlibrary.
import { isValidIsbn10, normalizeIsbn } from './isbn.ts';
export { OL_WORK_KEY } from './ids.ts';
import { cleanDescription, clip, olText, parseYear, positiveIntOrNull } from './text.ts';
import type {
  AuthorPayload,
  BookPayload,
  EditionFormat,
  EditionPayload,
  SearchResult,
} from './types.ts';

// "/works/OL123W" → "OL123W"
export function olKey(path: unknown): string | null {
  if (typeof path !== 'string') return null;
  const key = path.split('/').pop() ?? '';
  return /^OL\d+[WMA]$/.test(key) ? key : null;
}

function firstCover(covers: unknown): string | null {
  if (!Array.isArray(covers)) return null;
  const id = covers.find((c) => typeof c === 'number' && c > 0);
  return id === undefined ? null : String(id);
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

type OlSearchDoc = {
  key?: string;
  title?: string;
  subtitle?: string;
  author_name?: string[];
  first_publish_year?: number;
  cover_i?: number;
  isbn?: string[];
};

export type OlSearchHit = SearchResult & { isbn13s: string[] };

export function olSearchToHits(json: unknown): OlSearchHit[] {
  const docs = (json as { docs?: OlSearchDoc[] })?.docs;
  if (!Array.isArray(docs)) return [];
  const hits: OlSearchHit[] = [];
  for (const doc of docs) {
    const key = olKey(doc.key);
    const title = clip(doc.title, 500);
    if (!key || !key.endsWith('W') || !title) continue;
    hits.push({
      workId: null,
      ref: { source: 'openlibrary', id: key },
      title,
      subtitle: clip(doc.subtitle, 500),
      authors: [...new Set(strings(doc.author_name))].slice(0, 5),
      year: parseYear(doc.first_publish_year),
      cover: typeof doc.cover_i === 'number' && doc.cover_i > 0
        ? { kind: 'openlibrary', id: String(doc.cover_i) }
        : null,
      isbn13s: [
        ...new Set(strings(doc.isbn).map(normalizeIsbn).filter((i): i is string => !!i)),
      ],
    });
  }
  return hits;
}

// Open Library merges duplicate works by turning one into a redirect record.
export function olRedirectTarget(json: unknown): string | null {
  const record = json as { type?: { key?: string }; location?: string };
  return record?.type?.key === '/type/redirect' ? olKey(record.location) : null;
}

// An edition record (from /books/OL…M.json or /isbn/….json) → its work key.
export function olEditionWorkKey(json: unknown): string | null {
  const works = (json as { works?: { key?: string }[] })?.works;
  return Array.isArray(works) ? olKey(works[0]?.key) : null;
}

export function olAuthorKeys(work: unknown): string[] {
  const authors = (work as { authors?: { author?: { key?: string } }[] })?.authors;
  if (!Array.isArray(authors)) return [];
  const keys = authors.map((a) => olKey(a?.author?.key)).filter((k): k is string => !!k);
  return [...new Set(keys)].slice(0, 10);
}

const FORMATS: [RegExp, EditionFormat][] = [
  [/audio|mp3|cd/i, 'audiobook'],
  [/e-?book|kindle|epub|electronic|digital/i, 'ebook'],
  [/hard/i, 'hardcover'],
  [/paper|soft|mass market|trade/i, 'paperback'],
];

export function mapFormat(value: unknown): EditionFormat | null {
  if (typeof value !== 'string' || value.trim() === '') return null;
  for (const [pattern, format] of FORMATS) if (pattern.test(value)) return format;
  return 'other';
}

type OlEdition = {
  key?: string;
  title?: string;
  isbn_13?: string[];
  isbn_10?: string[];
  publishers?: string[];
  publish_date?: string;
  number_of_pages?: number;
  physical_format?: string;
  languages?: { key?: string }[];
  covers?: number[];
};

export function olEditionToPayload(edition: OlEdition): EditionPayload | null {
  const key = olKey(edition.key);
  if (!key) return null;
  const isbn13 = [...strings(edition.isbn_13), ...strings(edition.isbn_10)]
    .map(normalizeIsbn)
    .find((i): i is string => !!i) ?? null;
  const isbn10 = strings(edition.isbn_10)
    .map((i) => i.replace(/[\s-]/g, '').toUpperCase())
    .find(isValidIsbn10) ?? null;
  // "/languages/eng" → "eng" (MARC language code)
  const language = clip(edition.languages?.[0]?.key?.split('/').pop(), 20);
  return {
    title: clip(edition.title, 500),
    isbn_13: isbn13,
    isbn_10: isbn10,
    publisher: clip(strings(edition.publishers)[0], 300),
    published_date: clip(edition.publish_date, 40),
    page_count: positiveIntOrNull(edition.number_of_pages),
    format: mapFormat(edition.physical_format),
    language,
    cover_id: firstCover(edition.covers),
    external_ids: [{ source: 'openlibrary', value: key }],
  };
}

type OlAuthor = { key?: string; name?: string; bio?: unknown; photos?: number[] };

export function olAuthorToPayload(author: OlAuthor): AuthorPayload | null {
  const key = olKey(author.key);
  const name = clip(author.name, 300);
  if (!key || !name) return null;
  return {
    name,
    bio: clip(cleanDescription(olText(author.bio)), 20000),
    photo_cover_id: firstCover(author.photos),
    role: 'author',
    external_ids: [{ source: 'openlibrary', value: key }],
  };
}

type OlWork = {
  key?: string;
  title?: string;
  subtitle?: string;
  description?: unknown;
  covers?: number[];
  first_publish_date?: string;
};

// A work, its editions (/works/…/editions.json entries) and its authors → one upsert payload.
// Editions that repeat an ISBN are dropped: the database keeps ISBN-13s unique.
export function olWorkToPayload(
  work: OlWork,
  editions: OlEdition[],
  authors: OlAuthor[],
): BookPayload | null {
  const key = olKey(work.key);
  const title = clip(work.title, 500);
  if (!key || !title) return null;

  const seenIsbns = new Set<string>();
  const editionPayloads: EditionPayload[] = [];
  for (const edition of editions) {
    const payload = olEditionToPayload(edition);
    if (!payload) continue;
    if (payload.isbn_13) {
      if (seenIsbns.has(payload.isbn_13)) continue;
      seenIsbns.add(payload.isbn_13);
    }
    editionPayloads.push(payload);
  }

  const editionYears = editionPayloads
    .map((e) => parseYear(e.published_date))
    .filter((y): y is number => y !== null);
  const firstYear = parseYear(work.first_publish_date) ??
    (editionYears.length > 0 ? Math.min(...editionYears) : null);

  return {
    authority: 'primary',
    allow_fuzzy: false,
    work: {
      title,
      subtitle: clip(work.subtitle, 500),
      description: clip(cleanDescription(olText(work.description)), 20000),
      first_published_year: firstYear,
      default_cover_id: firstCover(work.covers) ??
        editionPayloads.find((e) => e.cover_id)?.cover_id ?? null,
      external_ids: [{ source: 'openlibrary', value: key }],
    },
    authors: authors.map(olAuthorToPayload).filter((a): a is AuthorPayload => !!a),
    editions: editionPayloads,
  };
}
