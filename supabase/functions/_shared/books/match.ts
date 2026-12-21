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

function key(title: string): string {
  return fold(title).replace(LEADING_ARTICLE, '');
}

// "Title: Subtitle" or "Title - Subtitle" → { full, main }.
function titleKeys(title: string): { full: string; main: string } {
  const clean = cleanTitle(title);
  return { full: key(clean), main: key(clean.split(/:|\s[-–—]\s/)[0] ?? clean) };
}

export function titlesMatch(a: string, b: string): boolean {
  const x = titleKeys(a);
  const y = titleKeys(b);
  if (!x.full || !y.full) return false;
  return x.full === y.full || (x.main !== '' && x.main === y.main);
}

// Subtitles that make a different book of the same name: an adaptation or a book about it.
const DERIVATIVE =
  /\b(graphic novel|manga|comic|summary|study guide|sparknotes|cliffs ?notes|workbook|analysis|companion|coloring|colouring|screenplay|abridged|book \d|vol(ume)? \d|part \d)\b/;

export function surname(name: string): string | null {
  const words = fold(name).split(' ').filter((w) => w && !NAME_SUFFIXES.has(w));
  return words.at(-1) ?? null;
}

export function authorsMatch(author: string | null, candidates: string[]): boolean {
  if (!author) return false;
  const wanted = surname(author);
  return wanted !== null && candidates.some((c) => surname(c) === wanted);
}

export type Candidate<T> = {
  id: T;
  title: string;
  subtitle?: string | null;
  authors: string[];
};

// How well a candidate's title matches: 2 for the same title (subtitles included), 1 for the
// same main title where one side has a subtitle the other lacks, 0 for anything else. A
// subtitle that marks an adaptation or a guide ("Dune: The Graphic Novel") is never a match.
function titleScore(row: string, candidate: { title: string; subtitle?: string | null }): number {
  const r = titleKeys(row);
  const full = candidate.subtitle ? `${candidate.title}: ${candidate.subtitle}` : candidate.title;
  const c = titleKeys(full);
  if (!r.full || !c.full) return 0;
  if (r.full === c.full) return 2;
  if (r.main === '' || r.main !== c.main) return 0;
  const extra = r.full.length > c.full.length ? r.full : c.full;
  return DERIVATIVE.test(extra.slice(r.main.length)) ? 0 : 1;
}

// The candidate that is the same book: same author surname (when the row has an author) and
// the best title match, earlier candidates (the search's relevance order) winning ties. Without
// an author, only the same full title counts.
export function pickMatch<T>(
  row: { title: string; author: string | null },
  candidates: Candidate<T>[],
): Candidate<T> | null {
  let best: Candidate<T> | null = null;
  let bestScore = 0;
  for (const c of candidates) {
    if (row.author && !authorsMatch(row.author, c.authors)) continue;
    const score = titleScore(row.title, c);
    if (score > bestScore && (row.author || score === 2)) {
      best = c;
      bestScore = score;
      if (score === 2) break;
    }
  }
  return best;
}
