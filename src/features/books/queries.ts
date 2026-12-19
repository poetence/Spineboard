import type { BookResolveResponse, BookSearchResponse, ResolveRef } from '@shared/books/types';
import { SEARCH_QUERY_MIN } from '@shared/schemas/books';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';

import { callFunction } from '@/lib/api';
import { supabase } from '@/lib/supabase';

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
export function useResolveBook() {
  return useMutation({
    mutationFn: (ref: ResolveRef) =>
      callFunction<BookResolveResponse>('book-resolve', { ref }).then((r) => r.workId),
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

export function useWork(workId: string) {
  return useQuery({
    queryKey: bookKeys.work(workId),
    staleTime: 10 * MINUTE,
    queryFn: async (): Promise<Work> => {
      const { data, error } = await supabase
        .from('works')
        .select(
          'id, title, subtitle, description, first_published_year, default_cover_id, ' +
            'work_authors(position, role, authors(id, name)), editions(count)',
        )
        .eq('id', workId)
        .single<{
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

export function useAuthor(authorId: string) {
  return useQuery({
    queryKey: bookKeys.author(authorId),
    staleTime: 10 * MINUTE,
    queryFn: async (): Promise<Author> => {
      const { data, error } = await supabase
        .from('authors')
        .select(
          'id, name, bio, photo_cover_id, ' +
            'work_authors(works(id, title, first_published_year, default_cover_id))',
        )
        .eq('id', authorId)
        .single<{
          id: string;
          name: string;
          bio: string | null;
          photo_cover_id: string | null;
          work_authors: { works: AuthorWork | null }[];
        }>();
      if (error) throw error;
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
