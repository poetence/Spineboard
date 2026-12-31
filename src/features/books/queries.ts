import type { BookResolveResponse, BookSearchResponse, ResolveRef } from '@shared/books/types';
import { SEARCH_QUERY_MIN } from '@shared/schemas/books';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { callFunction } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import { isUuid } from '@/lib/uuid';

import { type Edition, sortEditions } from './editions';

export const bookKeys = {
  search: (query: string) => ['books', 'search', query] as const,
  work: (workId: string) => ['books', 'work', workId] as const,
  editions: (workId: string) => ['books', 'editions', workId] as const,
  author: (authorId: string) => ['authors', authorId] as const,
};

const MINUTE = 60_000;

// Search goes through the book-search function (it can reach Open Library and Google); it
// reads only, but the providers' keys and rate limits live on the server.
export function useBookSearch(rawQuery: string) {
  const query = rawQuery.trim().replace(/\s+/g, ' ');
  return useQuery({
    queryKey: bookKeys.search(query.toLowerCase()),
    enabled: query.length >= SEARCH_QUERY_MIN,
    queryFn: () => callFunction<BookSearchResponse>('book-search', { query }),
    staleTime: 5 * MINUTE,
    placeholderData: keepPreviousData,
  });
}

// Adds a provider result to the catalog (or refreshes it) and returns our work id.
// Search results on hand learn the id too, so they can show where the book stands on your list.
export function useResolveBook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ref: ResolveRef) =>
      callFunction<BookResolveResponse>('book-resolve', { ref }).then((r) => r.workId),
    onSuccess: (workId, ref) =>
      queryClient.setQueriesData<BookSearchResponse>(
        { queryKey: ['books', 'search'] },
        (old) =>
          old && {
            ...old,
            results: old.results.map((r) =>
              r.ref?.source === ref.source && r.ref.id === ref.id ? { ...r, workId } : r,
            ),
          },
      ),
  });
}

export type WorkAuthor = { id: string; name: string; role: string };

export type Work = {
  id: string;
  title: string;
  subtitle: string | null;
  description: string | null;
  first_published_year: number | null;
  default_cover_id: string | null;
  authors: WorkAuthor[];
  editionCount: number;
};

// Ids come from URLs: anything that isn't a uuid can't be a book or author, so it's "not found"
// without asking (Postgres would reject it as an invalid uuid, which reads as a server error).
// null: no such book (or a malformed id). Errors are only for failed loads, which can be retried.
export function useWork(workId: string) {
  return useQuery({
    queryKey: bookKeys.work(workId),
    staleTime: 10 * MINUTE,
    queryFn: async (): Promise<Work | null> => {
      if (!isUuid(workId)) return null;
      const { data, error } = await supabase
        .from('works')
        .select(
          'id, title, subtitle, description, first_published_year, default_cover_id, ' +
            'work_authors(position, role, authors(id, name)), editions(count)',
        )
        .eq('id', workId)
        .maybeSingle<{
          id: string;
          title: string;
          subtitle: string | null;
          description: string | null;
          first_published_year: number | null;
          default_cover_id: string | null;
          work_authors: {
            position: number;
            role: string;
            authors: { id: string; name: string } | null;
          }[];
          editions: { count: number }[];
        }>();
      if (error) throw error;
      if (!data) return null;
      const { work_authors: workAuthors, editions, ...work } = data;
      return {
        ...work,
        authors: [...workAuthors]
          .sort((a, b) => a.position - b.position)
          .flatMap((wa) => (wa.authors ? [{ ...wa.authors, role: wa.role }] : [])),
        editionCount: editions[0]?.count ?? 0,
      };
    },
  });
}

export function useEditions(workId: string) {
  return useQuery({
    queryKey: bookKeys.editions(workId),
    staleTime: 10 * MINUTE,
    queryFn: async (): Promise<Edition[]> => {
      if (!isUuid(workId)) return [];
      const { data, error } = await supabase.from('editions').select('*').eq('work_id', workId);
      if (error) throw error;
      return sortEditions(data);
    },
  });
}

export type AuthorWork = {
  id: string;
  title: string;
  first_published_year: number | null;
  default_cover_id: string | null;
};

export type Author = {
  id: string;
  name: string;
  bio: string | null;
  photo_cover_id: string | null;
  works: AuthorWork[];
};

// null: no such author (or a malformed id).
export function useAuthor(authorId: string) {
  return useQuery({
    queryKey: bookKeys.author(authorId),
    staleTime: 10 * MINUTE,
    queryFn: async (): Promise<Author | null> => {
      if (!isUuid(authorId)) return null;
      const { data, error } = await supabase
        .from('authors')
        .select(
          'id, name, bio, photo_cover_id, ' +
            'work_authors(works(id, title, first_published_year, default_cover_id))',
        )
        .eq('id', authorId)
        .maybeSingle<{
          id: string;
          name: string;
          bio: string | null;
          photo_cover_id: string | null;
          work_authors: { works: AuthorWork | null }[];
        }>();
      if (error) throw error;
      if (!data) return null;
      const { work_authors: workAuthors, ...author } = data;
      const works = new Map<string, AuthorWork>();
      for (const wa of workAuthors) if (wa.works) works.set(wa.works.id, wa.works);
      return {
        ...author,
        works: [...works.values()].sort(
          (a, b) => (b.first_published_year ?? -1e4) - (a.first_published_year ?? -1e4),
        ),
      };
    },
  });
}
