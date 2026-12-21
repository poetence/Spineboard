// Turning a Goodreads or StoryGraph export into import rows (the `import` function's schema).
// Pure. What's carried over: the shelf, each dated read, the rating (to the nearest half star)
// and the review (as plain text). Anything we can't use safely is left out, never guessed.
import { normalizeIsbn } from '@shared/books/isbn';
import {
  IMPORT_MAX_READS,
  IMPORT_MAX_ROWS,
  type ImportRead,
  type ImportRow,
  type ImportSource,
} from '@shared/schemas/import';
import { REVIEW_MAX } from '@shared/schemas/library';

import { csvRecords } from './csv';

export type ParsedImport = {
  source: ImportSource;
  rows: ImportRow[];
  // Rows left out entirely (no title), and reviews too long to keep.
  skipped: number;
  longReviews: number;
};

export type ParseFailure = 'not_an_export' | 'empty' | 'too_many';

export type ParseResult = { ok: true; value: ParsedImport } | { ok: false; reason: ParseFailure };

// ---------------------------------------------------------------------------------------------
// Cells

// Goodreads wraps ISBNs as ="0300259360" so spreadsheets keep the leading zero.
function isbnCell(cell: string | undefined): string | null {
  const raw = (cell ?? '').replace(/^="?|"$/g, '').trim();
  if (!/^(\d{9}[\dXx]|\d{13})$/.test(raw.replace(/-/g, ''))) return null;
  return normalizeIsbn(raw);
}

// At most `max` UTF-16 units (the server's limit), never cutting an emoji in half.
export function clip(value: string, max: number): string {
  const cut = value.slice(0, max);
  return /[\uD800-\uDBFF]$/.test(cut) ? cut.slice(0, -1) : cut;
}

function text(cell: string | undefined, max: number): string | null {
  const value = (cell ?? '').replace(/\s+/g, ' ').trim();
  return value ? clip(value, max).trim() || null : null;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

// Reviews come as HTML (line breaks, paragraphs, a little formatting): keep the words and the
// paragraphs, drop the markup.
export function plainReview(html: string | undefined): string | null {
  if (!html) return null;
  const value = html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|blockquote)>/gi, '\n\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, (whole, name: string) => {
      if (name[0] === '#') {
        const code =
          name[1] === 'x' || name[1] === 'X'
            ? parseInt(name.slice(2), 16)
            : parseInt(name.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : whole;
      }
      return ENTITIES[name.toLowerCase()] ?? whole;
    })
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return value || null;
}

// Ratings: 0 or blank means none; anything else to the nearest half star, 0.5 to 5.
export function halfStars(cell: string | undefined): number | null {
  const n = Number((cell ?? '').trim());
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(5, Math.max(0.5, Math.round(n * 2) / 2));
}

export type DayOrder = 'dmy' | 'mdy';

function isoDate(y: number, m: number, d: number): string | null {
  if (y < 1000 || m < 1 || m > 12 || d < 1) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

const YMD = /^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/;
const XXY = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/;

// A date as YYYY-MM-DD, or null. Year-first dates are unambiguous; for the others, `order`
// says which comes first (see dayOrder).
export function parseDate(cell: string | undefined, order: DayOrder = 'dmy'): string | null {
  const value = (cell ?? '').trim();
  let m = YMD.exec(value);
  if (m) return isoDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = XXY.exec(value);
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return order === 'dmy' ? isoDate(Number(m[3]), b, a) : isoDate(Number(m[3]), a, b);
}

// Older StoryGraph exports write day-first or month-first dates depending on the account. Any
// date whose first part can't be a month settles it as day-first, and the reverse; with no
// such date, day-first.
export function dayOrder(cells: string[]): DayOrder {
  let dmy = false;
  let mdy = false;
  for (const cell of cells) {
    for (const m of cell.matchAll(/(\d{1,2})\/(\d{1,2})\/\d{4}/g)) {
      if (Number(m[1]) > 12) dmy = true;
      if (Number(m[2]) > 12) mdy = true;
    }
  }
  return mdy && !dmy ? 'mdy' : 'dmy';
}

// ---------------------------------------------------------------------------------------------
// Reads

type Review = { review: string | null; long: boolean };

function reviewOf(cell: string | undefined): Review {
  const review = plainReview(cell);
  if (review && review.length > REVIEW_MAX) return { review: null, long: true };
  return { review, long: false };
}

function read(
  status: ImportRead['status'],
  startedOn: string | null,
  finishedOn: string | null,
): ImportRead {
  // A start after the finish is a typo somewhere; keep the finish.
  const start = startedOn && finishedOn && startedOn > finishedOn ? null : startedOn;
  return {
    status,
    startedOn: start,
    finishedOn: status === 'in_progress' ? null : finishedOn,
    rating: null,
    review: null,
    hasSpoilers: false,
    isReread: false,
  };
}

// Oldest first; every read after the first finished one is a reread. The rating and review go
// on the latest finished (or DNF) read: exports keep one of each per book.
function finishReads(
  reads: ImportRead[],
  rating: number | null,
  review: string | null,
  spoilers: boolean,
): ImportRead[] {
  const sorted = [...reads]
    .sort((x, y) =>
      (x.finishedOn ?? x.startedOn ?? '').localeCompare(y.finishedOn ?? y.startedOn ?? ''),
    )
    .slice(-IMPORT_MAX_READS);
  let seenFinished = false;
  for (const r of sorted) {
    if (r.status === 'finished') {
      r.isReread = seenFinished;
      seenFinished = true;
    }
  }
  const target = sorted.findLast((r) => r.status !== 'in_progress');
  if (target) {
    target.rating = rating;
    target.review = review;
    target.hasSpoilers = Boolean(review) && spoilers;
  }
  return sorted;
}

// ---------------------------------------------------------------------------------------------
// Goodreads

const GOODREADS_DNF = /(^|[-_ ])(dnf|did[-_ ]?not[-_ ]?finish|abandon(ed)?|gave[-_ ]?up)([-_ ]|$)/i;

function goodreadsRow(
  r: Record<string, string>,
  position: number,
  long: { n: number },
): ImportRow | null {
  const title = text(r['Title'], 500);
  if (!title) return null;
  const shelfName = (r['Exclusive Shelf'] ?? '').trim().toLowerCase();
  const rating = halfStars(r['My Rating']);
  const { review, long: tooLong } = reviewOf(r['My Review']);
  if (tooLong) long.n++;
  const finishedOn = parseDate(r['Date Read']);
  const spoilers = (r['Spoiler'] ?? '').trim().toLowerCase() === 'true';

  let shelf: ImportRow['shelf'];
  if (shelfName === 'read') shelf = 'read';
  else if (shelfName === 'currently-reading') shelf = 'reading';
  else if (shelfName === 'to-read') shelf = 'want_to_read';
  else if (GOODREADS_DNF.test(shelfName)) shelf = 'dnf';
  else shelf = finishedOn || rating ? 'read' : 'want_to_read';

  // Goodreads keeps only the latest finish date, so one read at most, and only when there's
  // something to say (a date, a rating or a review): the shelf already says you read it.
  const reads: ImportRead[] = [];
  if ((shelf === 'read' || shelf === 'dnf') && (finishedOn || rating || review)) {
    reads.push(read(shelf === 'read' ? 'finished' : 'dnf', null, finishedOn));
  }
  return {
    position,
    title,
    author: text(r['Author'], 300),
    isbn13: isbnCell(r['ISBN13']) ?? isbnCell(r['ISBN']),
    shelf,
    reads: finishReads(reads, rating, review, spoilers),
  };
}

// ---------------------------------------------------------------------------------------------
// StoryGraph

const STORYGRAPH_SHELVES: Record<string, ImportRow['shelf']> = {
  read: 'read',
  'currently-reading': 'reading',
  'to-read': 'want_to_read',
  'did-not-finish': 'dnf',
};

const DATE_TOKEN = String.raw`(\d{4}[/.-]\d{1,2}[/.-]\d{1,2}|\d{1,2}[/.]\d{1,2}[/.]\d{4})`;
const RANGE = new RegExp(String.raw`^${DATE_TOKEN}?\s*(-)?\s*${DATE_TOKEN}?$`);

// "2024/03/20" (finished), "2026/10/02-" (started), "2025/01/10-2025/02/10", comma-separated.
export function parseRanges(
  cell: string | undefined,
  order: DayOrder,
): { startedOn: string | null; finishedOn: string | null; open: boolean }[] {
  return (cell ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .flatMap((part) => {
      const m = RANGE.exec(part);
      if (!m) return [];
      const [, first, dash, second] = m;
      if (!dash) {
        const finishedOn = parseDate(first, order);
        return finishedOn ? [{ startedOn: null, finishedOn, open: false }] : [];
      }
      const startedOn = parseDate(first, order);
      const finishedOn = parseDate(second, order);
      if (!startedOn && !finishedOn) return [];
      return [{ startedOn, finishedOn, open: !second }];
    });
}

function storygraphRow(
  r: Record<string, string>,
  position: number,
  order: DayOrder,
  long: { n: number },
): ImportRow | null {
  const title = text(r['Title'], 500);
  if (!title) return null;
  const shelf = STORYGRAPH_SHELVES[(r['Read Status'] ?? '').trim().toLowerCase()] ?? 'want_to_read';
  const rating = halfStars(r['Star Rating']);
  const { review, long: tooLong } = reviewOf(r['Review']);
  if (tooLong) long.n++;

  const reads: ImportRead[] = [];
  if (shelf !== 'want_to_read') {
    let ranges = parseRanges(r['Dates Read'], order);
    if (ranges.length === 0) {
      const last = parseDate(r['Last Date Read'], order);
      if (last) ranges = [{ startedOn: null, finishedOn: last, open: false }];
    }
    const done = shelf === 'dnf' ? 'dnf' : 'finished';
    const openRange = ranges.findLast((x) => x.open);
    for (const x of ranges) {
      if (x.open) continue;
      reads.push(read(done, x.startedOn, x.finishedOn));
    }
    // One read in progress at most: the latest start without an end.
    if (openRange && shelf !== 'dnf') reads.push(read('in_progress', openRange.startedOn, null));
    if (
      !reads.some((x) => x.status !== 'in_progress') &&
      shelf !== 'reading' &&
      (rating || review)
    ) {
      reads.push(read(done, null, null));
    }
  }
  const authors = text(r['Authors'], 1000);
  return {
    position,
    title,
    author: authors ? text(authors.split(',')[0], 300) : null,
    isbn13: isbnCell(r['ISBN/UID']),
    shelf,
    reads: finishReads(reads, rating, review, false),
  };
}

// ---------------------------------------------------------------------------------------------

export function detectSource(header: string[]): ImportSource | null {
  const has = (name: string) => header.includes(name);
  if (has('Title') && has('Exclusive Shelf') && has('My Rating')) return 'goodreads';
  if (has('Title') && has('Read Status') && has('ISBN/UID')) return 'storygraph';
  return null;
}

export function parseExport(csv: string): ParseResult {
  const { header, records } = csvRecords(csv);
  const source = detectSource(header);
  if (!source) return { ok: false, reason: 'not_an_export' };
  if (records.length > IMPORT_MAX_ROWS) return { ok: false, reason: 'too_many' };

  const order =
    source === 'storygraph'
      ? dayOrder(records.map((r) => `${r['Dates Read'] ?? ''} ${r['Last Date Read'] ?? ''}`))
      : 'dmy';
  const long = { n: 0 };
  const rows: ImportRow[] = [];
  for (const record of records) {
    const row =
      source === 'goodreads'
        ? goodreadsRow(record, rows.length, long)
        : storygraphRow(record, rows.length, order, long);
    if (row) rows.push(row);
  }
  if (rows.length === 0) return { ok: false, reason: 'empty' };
  return {
    ok: true,
    value: { source, rows, skipped: records.length - rows.length, longReviews: long.n },
  };
}
