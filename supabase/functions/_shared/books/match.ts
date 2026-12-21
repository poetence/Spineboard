// Matching an imported row (title, author) to a search result, for rows without a usable ISBN.
// Pure TypeScript. Deliberately strict: a wrong book on someone's shelf is worse than a row
// they search for by hand, so it needs the same title (or main title, before a subtitle) and
// the same author surname.

// Goodreads appends the series to titles: "The Way of Kings (The Stormlight Archive, #1)".
const SERIES_SUFFIX = /\s*\([^()]*#\s*\d[\d.,-]*\)\s*$/;
const LEADING_ARTICLE = /^(the|a|an) /;
const NAME_SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'phd', 'md']);

function fold(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// The title without a Goodreads series suffix.
export function cleanTitle(title: string): string {
  return title.replace(SERIES_SUFFIX, '').trim();
}

function titleKeys(title: string): { full: string; main: string } {
  const clean = cleanTitle(title);
  const full = fold(clean).replace(LEADING_ARTICLE, '');
  const main = fold(clean.split(/:|\s[-–—]\s/)[0] ?? clean).replace(LEADING_ARTICLE, '');
  return { full, main };
}

export function titlesMatch(a: string, b: string): boolean {
  const x = titleKeys(a);
  const y = titleKeys(b);
  if (!x.full || !y.full) return false;
  return x.full === y.full || (x.main !== '' && x.main === y.main);
}

export function surname(name: string): string | null {
  const words = fold(name).split(' ').filter((w) => w && !NAME_SUFFIXES.has(w));
  return words.at(-1) ?? null;
}

export function authorsMatch(author: string | null, candidates: string[]): boolean {
  if (!author) return false;
  const wanted = surname(author);
  return wanted !== null && candidates.some((c) => surname(c) === wanted);
}

export type Candidate<T> = { id: T; title: string; authors: string[] };

// The first candidate (in the search's relevance order) that is the same book. Without an
// author, only an exact full-title match counts.
export function pickMatch<T>(
  row: { title: string; author: string | null },
  candidates: Candidate<T>[],
): Candidate<T> | null {
  for (const c of candidates) {
    if (row.author) {
      if (titlesMatch(row.title, c.title) && authorsMatch(row.author, c.authors)) return c;
    } else if (titleKeys(row.title).full === titleKeys(c.title).full) {
      return c;
    }
  }
  return null;
}
