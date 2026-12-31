// Open Graph previews for shared links (web server output). Runs on the server per request, as
// an anonymous visitor: RLS decides what a preview may show, exactly as for a signed-out
// reader, so private accounts preview with their name only.
import type { Metadata } from 'expo-router/server';

import { coverUri, olCover } from '@/features/books/covers';
import { formatScore } from '@/features/ranking/format';
import i18n from '@/i18n';
import { formatNumber } from '@/i18n/format';
import { env } from '@/lib/env';
import type { Enums } from '@/lib/database.types';

const SITE = 'Spineboard';
const EXCERPT_MAX = 160;

export type PreviewPerson = {
  username: string;
  display_name: string | null;
  bio: string | null;
  is_private: boolean;
};

export type PreviewBook = {
  title: string;
  author: string | null;
  coverId: string | null;
};

export type PreviewTake = {
  rank: number | null;
  score: number | null;
  bucket: Enums<'rank_bucket'> | null;
  rating: number | null;
  // Only reviews without spoilers; never shown in a preview otherwise.
  review: string | null;
};

function nameOf(person: PreviewPerson): string {
  return person.display_name?.trim() || `@${person.username}`;
}

export function excerpt(text: string, max = EXCERPT_MAX): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

export function profileMetadata(person: PreviewPerson | null, url: string | null): Metadata {
  if (!person) return { title: SITE, robots: { index: false } };
  const name = nameOf(person);
  const title = person.display_name?.trim()
    ? i18n.t('share.meta.profileTitle', { name, username: person.username })
    : i18n.t('share.meta.profileTitleUsername', { username: person.username });
  const description =
    (!person.is_private && person.bio ? excerpt(person.bio) : null) ??
    i18n.t('share.meta.profileDescription', { name });
  return {
    title,
    description,
    openGraph: { title, description, type: 'profile', siteName: SITE, url: url ?? undefined },
    twitter: { card: 'summary', title, description },
  };
}

export function personBookMetadata(
  person: PreviewPerson | null,
  book: PreviewBook | null,
  take: PreviewTake | null,
  url: string | null,
): Metadata {
  if (!person || !book) return { title: SITE, robots: { index: false } };
  const name = nameOf(person);
  const title = i18n.t('share.meta.bookTitle', { name, title: book.title });
  const parts: string[] = [];
  if (take?.rank) {
    parts.push(
      take.score !== null
        ? i18n.t('feed.rankScore', {
            rank: formatNumber(take.rank),
            score: formatScore(take.score),
          })
        : i18n.t('feed.rank', { rank: formatNumber(take.rank) }),
    );
  }
  if (take?.bucket) parts.push(i18n.t(`ranking.buckets.${take.bucket}`));
  if (take?.rating) {
    parts.push(i18n.t('share.meta.rating', { rating: formatNumber(take.rating) }));
  }
  const byline = book.author ? i18n.t('share.meta.byAuthor', { author: book.author }) : null;
  const summary = [byline, parts.join(' · ') || null].filter(Boolean).join(' · ');
  const description = take?.review ? `${summary}. “${excerpt(take.review)}”` : summary || SITE;
  const image = coverUri(olCover(book.coverId), 'L');
  const alt = book.author
    ? i18n.t('books.coverAlt', { title: book.title, author: book.author })
    : i18n.t('books.coverAltNoAuthor', { title: book.title });
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
      siteName: SITE,
      url: url ?? undefined,
      images: image ? [{ url: image, alt }] : undefined,
    },
    twitter: {
      card: 'summary',
      title,
      description,
      images: image ? [{ url: image, alt }] : undefined,
    },
  };
}

// --- Server-side reads (anon key, plain REST: no session, no storage) ---------------------------

const LOOKUP_TIMEOUT_MS = 3000;

// Any failure (Supabase down or slow, a bad response) means "nothing found": the page still
// renders, with the default preview, instead of failing to render at all.
async function rest<T>(path: string): Promise<T[]> {
  try {
    const response = await fetch(`${env.supabaseUrl}/rest/v1/${path}`, {
      headers: { apikey: env.supabaseAnonKey, accept: 'application/json' },
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    if (!response.ok) return [];
    const body: unknown = await response.json();
    return Array.isArray(body) ? (body as T[]) : [];
  } catch {
    return [];
  }
}

type ProfileRow = PreviewPerson & { id: string };

export async function fetchPerson(rawUsername: string): Promise<ProfileRow | null> {
  // Usernames are stored lowercase; links may not be (the app lowercases too).
  const username = rawUsername.toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return null;
  const rows = await rest<ProfileRow>(
    `profiles?select=id,username,display_name,bio,is_private&username=eq.${username}&limit=1`,
  );
  return rows[0] ?? null;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchPersonBook(username: string, workId: string) {
  const person = await fetchPerson(username);
  if (!person || !UUID.test(workId)) return { person, book: null, take: null };
  const [works, ranked, reads, shelves] = await Promise.all([
    rest<{
      title: string;
      default_cover_id: string | null;
      work_authors: { position: number; authors: { name: string } | null }[];
    }>(`works?select=title,default_cover_id,work_authors(position,authors(name))&id=eq.${workId}`),
    rest<{ overall_rank: number | null; score: number | null; bucket: Enums<'rank_bucket'> }>(
      `ranked_books?select=overall_rank,score,bucket&user_id=eq.${person.id}&work_id=eq.${workId}`,
    ),
    rest<{ rating: number | null; review: string | null; has_spoilers: boolean }>(
      `reads?select=rating,review,has_spoilers&user_id=eq.${person.id}&work_id=eq.${workId}` +
        '&status=eq.finished&order=finished_on.desc.nullslast&limit=1',
    ),
    // Their copy's cover (computed: their shelf's edition, else the book's default).
    rest<{ cover: string | null }>(
      `shelf_entries?select=cover:user_cover_id&user_id=eq.${person.id}&work_id=eq.${workId}`,
    ),
  ]);
  const work = works[0];
  const book = work
    ? {
        title: work.title,
        author:
          [...work.work_authors].sort((a, b) => a.position - b.position)[0]?.authors?.name ?? null,
        coverId: shelves[0]?.cover ?? work.default_cover_id,
      }
    : null;
  const rank = ranked[0];
  const read = reads[0];
  const take: PreviewTake | null =
    rank || read
      ? {
          rank: rank?.overall_rank ?? null,
          score: rank?.score === null || rank?.score === undefined ? null : Number(rank.score),
          bucket: rank?.bucket ?? null,
          rating: read?.rating === null || read?.rating === undefined ? null : Number(read.rating),
          review: read && !read.has_spoilers && read.review ? read.review : null,
        }
      : null;
  return { person, book, take };
}

// The page's own address, for og:url.
export function requestUrl(request: { url: string } | undefined): string | null {
  return request?.url ?? null;
}
