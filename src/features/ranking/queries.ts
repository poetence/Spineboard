import type { RankInsertInput, RankRemoveInput } from '@shared/schemas/ranking';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/auth-provider';
import {
  libraryKeys,
  type RawWork,
  toSummary,
  useShelf,
  OWNER_COVER,
  WORK_SUMMARY,
  type WorkSummary,
} from '@/features/library/queries';
import { invalidateActivity } from '@/lib/activity';
import { callFunction } from '@/lib/api';
import { supabase } from '@/lib/supabase';
import type { Bucket } from '@/ranking/constants';

export const rankingKeys = {
  all: ['ranking'] as const,
  list: (userId: string) => ['ranking', 'list', userId] as const,
  version: (userId: string) => ['ranking', 'version', userId] as const,
};

export type RankedBook = {
  workId: string;
  bucket: Bucket;
  position: number;
  overallRank: number;
  bucketSize: number;
  // null until the owner has ranked enough books (the view decides).
  score: number | null;
  work: WorkSummary;
};

type RankedRow = {
  work_id: string;
  bucket: Bucket;
  position: number;
  overall_rank: number;
  bucket_size: number;
  score: number | null;
  cover: string | null;
  works: RawWork | null;
};

// Someone's whole ranked list, best first (RLS decides who can see it).
export function useRankedBooks(userId: string | null) {
  return useQuery({
    queryKey: rankingKeys.list(userId ?? ''),
    enabled: userId !== null,
    queryFn: async (): Promise<RankedBook[]> => {
      const { data, error } = await supabase
        .from('ranked_books')
        .select(
          `work_id, bucket, position, overall_rank, bucket_size, score, ${OWNER_COVER}, ${WORK_SUMMARY}`,
        )
        .eq('user_id', userId as string)
        .order('overall_rank')
        .returns<RankedRow[]>();
      if (error) throw error;
      return data.flatMap((row) =>
        row.works
          ? [
              {
                workId: row.work_id,
                bucket: row.bucket,
                position: row.position,
                overallRank: row.overall_rank,
                bucketSize: row.bucket_size,
                score: row.score === null ? null : Number(row.score),
                work: toSummary(row.works, row.cover),
              },
            ]
          : [],
      );
    },
  });
}

export function useMyRankedBooks() {
  return useRankedBooks(useUserId());
}

// Books on my read shelf I haven't ranked yet, most recently shelved first.
export function useUnrankedReads() {
  const userId = useUserId();
  const ranked = useRankedBooks(userId);
  const read = useShelf(userId, 'read');
  const rankedIds = new Set((ranked.data ?? []).map((b) => b.workId));
  const unranked = (read.data ?? []).map((item) => item.work).filter((w) => !rankedIds.has(w.id));
  return { ranked, read, unranked };
}

// The version the ranking flow starts from (optimistic concurrency, docs/PLAN.md §4.1).
export function useRankingVersion() {
  const userId = useUserId();
  return useQuery({
    queryKey: rankingKeys.version(userId ?? ''),
    enabled: userId !== null,
    queryFn: async (): Promise<number> => {
      const { data, error } = await supabase
        .from('ranking_state')
        .select('version')
        .eq('user_id', userId as string)
        .maybeSingle();
      if (error) throw error;
      return data ? Number(data.version) : 0;
    },
  });
}

function useInvalidateRanking() {
  const queryClient = useQueryClient();
  return () => {
    invalidateActivity(queryClient);
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: rankingKeys.all }),
      queryClient.invalidateQueries({ queryKey: libraryKeys.all }),
    ]);
  };
}

export function useRankInsert() {
  const invalidate = useInvalidateRanking();
  return useMutation({
    mutationFn: (input: RankInsertInput) =>
      callFunction<{ version: number }>('rank-insert', input).then((r) => r.version),
    // Not awaited: the ranking flow does its own waiting (for the reload after a conflict, or the
    // new list on the result screen), and would otherwise sit through a failing refresh twice.
    onSettled: () => {
      void invalidate();
    },
  });
}

export function useRankRemove() {
  const invalidate = useInvalidateRanking();
  return useMutation({
    mutationFn: (input: RankRemoveInput) =>
      callFunction<{ version: number }>('rank-remove', input).then((r) => r.version),
    onSettled: invalidate,
  });
}
