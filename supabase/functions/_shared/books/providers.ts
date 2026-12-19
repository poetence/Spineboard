// HTTP clients for Open Library and Google Books. Deno only (reads env, uses fetch).
//
// Env (Edge Function secrets, all optional):
//   OPENLIBRARY_BASE_URL    default https://openlibrary.org (tests point it elsewhere)
//   OPENLIBRARY_USER_AGENT  default identifies Spineboard and its repo, which Open Library asks
//                           for and rewards with a higher rate limit
//   GOOGLE_BOOKS_API_KEY    enables Google gap-fill; without it Google is skipped
//   GOOGLE_BOOKS_BASE_URL   default https://www.googleapis.com
import { AppError } from '../http.ts';

const DEFAULT_USER_AGENT = 'Spineboard/0.1 (+https://github.com/poetence/Spineboard)';
const TIMEOUT_MS = 8000;

function env(name: string): string | undefined {
  const value = Deno.env.get(name);
  return value && value.length > 0 ? value : undefined;
}

async function getJson(url: string, headers: Record<string, string> = {}): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    console.error('upstream fetch failed', new URL(url).host, err);
    throw new AppError('upstream_unavailable');
  }
  if (res.status === 404) {
    await res.body?.cancel();
    return null;
  }
  if (!res.ok) {
    await res.body?.cancel();
    console.error('upstream error', new URL(url).host, res.status);
    throw new AppError('upstream_unavailable');
  }
  return await res.json();
}

function olGet(path: string): Promise<unknown> {
  const base = env('OPENLIBRARY_BASE_URL') ?? 'https://openlibrary.org';
  return getJson(`${base}${path}`, {
    'user-agent': env('OPENLIBRARY_USER_AGENT') ?? DEFAULT_USER_AGENT,
    accept: 'application/json',
  });
}

const SEARCH_FIELDS =
  'key,title,subtitle,author_name,first_publish_year,cover_i,isbn,edition_count';

export const openLibrary = {
  search: (query: string, limit = 20) =>
    olGet(
      `/search.json?q=${encodeURIComponent(query)}&fields=${SEARCH_FIELDS}&limit=${limit}`,
    ),
  work: (key: string) => olGet(`/works/${key}.json`),
  editions: (key: string) => olGet(`/works/${key}/editions.json?limit=50`),
  author: (key: string) => olGet(`/authors/${key}.json`),
  isbn: (isbn13: string) => olGet(`/isbn/${isbn13}.json`),
};

function googleGet(path: string, params: Record<string, string>): Promise<unknown> {
  const key = env('GOOGLE_BOOKS_API_KEY');
  if (!key) return Promise.resolve(null);
  const base = env('GOOGLE_BOOKS_BASE_URL') ?? 'https://www.googleapis.com';
  const query = new URLSearchParams({ ...params, key });
  return getJson(`${base}/books/v1${path}?${query}`);
}

export const googleBooks = {
  enabled: () => env('GOOGLE_BOOKS_API_KEY') !== undefined,
  search: (query: string) =>
    googleGet('/volumes', { q: query, maxResults: '10', printType: 'books' }),
  volume: (id: string) => googleGet(`/volumes/${encodeURIComponent(id)}`, {}),
  byIsbn: async (isbn13: string) => {
    const json = (await googleGet('/volumes', { q: `isbn:${isbn13}`, maxResults: '1' })) as
      | { items?: unknown[] }
      | null;
    return json?.items?.[0] ?? null;
  },
};
