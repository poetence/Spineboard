import type {
  LogReadInput,
  ReadStatus,
  SetCoverInput,
  SetShelfInput,
  ShelfStatus,
} from '@shared/schemas/library';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/auth-provider';
import { invalidateActivity } from '@/lib/activity';
import { callFunction } from '@/lib/api';
import type { Tables } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { isUuid } from '@/lib/uuid';

// Rows as `select('*')` returns them (the computed cover is asked for by name: OWNER_COVER).
export type ShelfEntry = Omit<Tables<'shelf_entries'>, 'user_cover_id'>;
export type Read = Omit<Tables<'reads'>, 'user_cover_id'>;

export const libraryKeys = {
  all: ['library'] as const,
  shelfEntry: (userId: string | null, workId: string) =>
    ['library', 'shelf-entry', userId, workId] as const,
  shelf: (userId: string, status: ShelfStatus) => ['library', 'shelf', userId, status] as const,
  shelfCounts: (userId: string) => ['library', 'shelf-counts', userId] as const,
  readsForWork: (userId: string | null, workId: string) =>
    ['library', 'reads', userId, workId] as const,
  readingSince: (userId: string) => ['library', 'reading-since', userId] as const,
  read: (readId: string) => ['library', 'read', readId] as const,
  diary: (userId: string) => ['library', 'diary', userId] as const,
  reviews: (workId: string) => ['library', 'reviews', workId] as const,
  cover: (userId: string, workId: string) => ['library', 'cover', userId, workId] as const,
};

// A work as shown in lists: title, cover and primary author. In someone's library the cover is
// the one they chose (their shelf's cover_edition_id), else the book's default.
export type WorkSummary = {
  id: string;
  title: string;
  cover_id: string | null;
  author: string | null;
};

// The library owner's cover for the row's book (a computed field: docs/PLAN.md §3.2).
export const OWNER_COVER = 'cover:user_cover_id';

export const WORK_SUMMARY =
  'works(id, title, default_cover_id, work_authors(position, authors(name)))';

export type RawWork = {
  id: string;
  title: string;
  default_cover_id: string | null;
  work_authors: { position: number; authors: { name: string } | null }[];
};

// `cover`: the owner's cover from OWNER_COVER, where the row belongs to someone's library.
export function toSummary(work: RawWork, cover?: string | null): WorkSummary {
  const first = [...work.work_authors].sort((a, b) => a.position - b.position)[0];
  return {
    id: work.id,
    title: work.title,
    cover_id: cover ?? work.default_cover_id,
    author: first?.authors?.name ?? null,
  };
}

// ---------------------------------------------------------------------------------------------
// Reads (all through RLS: private accounts and blocks are enforced in the database)

export function useMyShelfEntry(workId: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: libraryKeys.shelfEntry(userId, workId),
    enabled: userId !== null,
    queryFn: async (): Promise<ShelfEntry | null> => {
      if (!isUuid(workId)) return null;
      const { data, error } = await supabase
        .from('shelf_entries')
        .select('*')
        .eq('user_id', userId as string)
        .eq('work_id', workId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

// Someone's cover for a book: the one they chose, else the default (null when the book isn't
// on their shelves, or their library is hidden from the viewer).
export function useOwnerCover(userId: string | null, workId: string) {
  return useQuery({
    queryKey: libraryKeys.cover(userId ?? '', workId),
    enabled: userId !== null,
    queryFn: async (): Promise<string | null> => {
      if (!isUuid(workId)) return null;
      const { data, error } = await supabase
        .from('shelf_entries')
        .select(OWNER_COVER)
        .eq('user_id', userId as string)
        .eq('work_id', workId)
        .returns<{ cover: string | null }[]>();
      if (error) throw error;
      return data[0]?.cover ?? null;
    },
  });
}

export function useMyReadsForWork(workId: string) {
  return useReadsForWork(useUserId(), workId);
}

// Someone's reads of a book, newest first (in progress first). RLS decides who can see them.
export function useReadsForWork(userId: string | null, workId: string) {
  return useQuery({
    queryKey: libraryKeys.readsForWork(userId, workId),
    enabled: userId !== null,
    queryFn: async (): Promise<Read[]> => {
      if (!isUuid(workId)) return [];
      const { data, error } = await supabase
        .from('reads')
        .select('*')
        .eq('user_id', userId as string)
        .eq('work_id', workId)
        .order('finished_on', { ascending: false, nullsFirst: true })
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
  });
}

// When someone started each book they're in the middle of, by work id (only those with a date).
export function useReadingSince(userId: string | null) {
  return useQuery({
    queryKey: libraryKeys.readingSince(userId ?? ''),
    enabled: userId !== null,
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await supabase
        .from('reads')
        .select('work_id, started_on')
        .eq('user_id', userId as string)
        .eq('status', 'in_progress')
        .not('started_on', 'is', null);
      if (error) throw error;
      return Object.fromEntries(data.map((r) => [r.work_id, r.started_on as string]));
    },
  });
}

export function useRead(readId: string | undefined) {
  return useQuery({
    queryKey: libraryKeys.read(readId ?? ''),
    enabled: Boolean(readId),
    queryFn: async (): Promise<Read> => {
      const { data, error } = await supabase
        .from('reads')
        .select('*')
        .eq('id', readId as string)
        .single();
      if (error) throw error;
      return data;
    },
  });
}

export type ShelfItem = { status: ShelfStatus; updated_at: string; work: WorkSummary };

// Most recently changed first. The first 300 per shelf; pagination arrives with M6.
export function useShelf(userId: string | null, status: ShelfStatus) {
  return useQuery({
    queryKey: libraryKeys.shelf(userId ?? '', status),
    enabled: userId !== null,
    queryFn: async (): Promise<ShelfItem[]> => {
      const { data, error } = await supabase
        .from('shelf_entries')
        .select(`status, updated_at, ${OWNER_COVER}, ${WORK_SUMMARY}`)
        .eq('user_id', userId as string)
        .eq('status', status)
        .order('updated_at', { ascending: false })
        .limit(300)
        .returns<
          { status: ShelfStatus; updated_at: string; cover: string | null; works: RawWork | null }[]
        >();
      if (error) throw error;
      return data.flatMap((row) =>
        row.works
          ? [
              {
                status: row.status,
                updated_at: row.updated_at,
                work: toSummary(row.works, row.cover),
              },
            ]
          : [],
      );
    },
  });
}

export function useShelfCounts(userId: string | null) {
  return useQuery({
    queryKey: libraryKeys.shelfCounts(userId ?? ''),
    enabled: userId !== null,
    queryFn: async (): Promise<Record<ShelfStatus, number>> => {
      const { data, error } = await supabase
        .from('shelf_entries')
        .select('status')
        .eq('user_id', userId as string);
      if (error) throw error;
      const counts: Record<ShelfStatus, number> = { want_to_read: 0, reading: 0, read: 0, dnf: 0 };
      for (const row of data) counts[row.status] += 1;
      return counts;
    },
  });
}

export type DiaryEntry = Read & { work: WorkSummary };

// Logged reads, newest first (undated last). In-progress reads aren't diary entries yet.
export function useDiary(userId: string | null) {
  return useQuery({
    queryKey: libraryKeys.diary(userId ?? ''),
    enabled: userId !== null,
    queryFn: async (): Promise<DiaryEntry[]> => {
      const { data, error } = await supabase
        .from('reads')
        .select(`*, ${OWNER_COVER}, ${WORK_SUMMARY}`)
        .eq('user_id', userId as string)
        .neq('status', 'in_progress')
        .order('finished_on', { ascending: false, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(300)
        .returns<(Read & { cover: string | null; works: RawWork | null })[]>();
      if (error) throw error;
      return data.flatMap(({ works, cover, ...read }) =>
        works ? [{ ...read, work: toSummary(works, cover) }] : [],
      );
    },
  });
}

export type Review = Read & {
  profile: { username: string | null; display_name: string | null } | null;
};

// Other people's reviews of a book that the viewer is allowed to see.
export function useWorkReviews(workId: string) {
  const userId = useUserId();
  return useQuery({
    queryKey: libraryKeys.reviews(workId),
    queryFn: async (): Promise<Review[]> => {
      if (!isUuid(workId)) return [];
      let query = supabase
        .from('reads')
        .select('*, profiles(username, display_name)')
        .eq('work_id', workId)
        .not('review', 'is', null)
        .order('created_at', { ascending: false })
        .limit(30);
      if (userId) query = query.neq('user_id', userId);
      const { data, error } = await query.returns<(Read & { profiles: Review['profile'] })[]>();
      if (error) throw error;
      return data.map(({ profiles, ...read }) => ({ ...read, profile: profiles }));
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Writes (Edge Functions)

// Shelving, logging and choosing a cover can all change the cover a book shows, so the ranked list
// and the feed refresh too.
function useInvalidateLibrary() {
  const queryClient = useQueryClient();
  return () => {
    invalidateActivity(queryClient);
    // Literal key (rankingKeys.all): ranking's queries import this module.
    void queryClient.invalidateQueries({ queryKey: ['ranking'] });
    return queryClient.invalidateQueries({ queryKey: libraryKeys.all });
  };
}

export function useSetShelf() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: (input: SetShelfInput) =>
      callFunction<{ shelf: ShelfEntry | null }>('set-shelf', input).then((r) => r.shelf),
    onSuccess: invalidate,
  });
}

// Choose the edition whose cover a shelved book shows (null: the book's default).
export function useSetCover() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: (input: SetCoverInput) =>
      callFunction<{ shelf: ShelfEntry }>('set-cover', input).then((r) => r.shelf),
    onSuccess: invalidate,
  });
}

export function useLogRead() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: (input: LogReadInput) =>
      callFunction<{ read: Read }>('log-read', input).then((r) => r.read),
    onSuccess: invalidate,
  });
}

export function useDeleteRead() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: (readId: string) => callFunction('delete-read', { readId }),
    onSuccess: invalidate,
  });
}

export function readStatusForShelf(status: ShelfStatus | null | undefined): ReadStatus {
  if (status === 'reading') return 'in_progress';
  if (status === 'dnf') return 'dnf';
  return 'finished';
}
