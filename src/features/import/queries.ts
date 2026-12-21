// Library import: the latest import, its rows we couldn't place, and the calls that run one
// (the `import` function, see supabase/functions/import/index.ts).
import {
  IMPORT_BATCH,
  IMPORT_BATCH_BYTES,
  type ImportProgress,
  type ImportRow,
  type ImportSource,
} from '@shared/schemas/import';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/auth-provider';
import { libraryKeys } from '@/features/library/queries';
import { invalidateActivity } from '@/lib/activity';
import { callFunction } from '@/lib/api';
import type { Tables } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export const importKeys = {
  all: ['import'] as const,
  latest: (userId: string) => ['import', 'latest', userId] as const,
  problems: (importId: string) => ['import', 'problems', importId] as const,
};

export type ImportSummary = Pick<
  Tables<'imports'>,
  'id' | 'source' | 'status' | 'total' | 'created_at'
> & {
  // Rows the server has (fewer than total when sending stopped part way).
  added: number;
};

export function useLatestImport() {
  const userId = useUserId();
  return useQuery({
    queryKey: importKeys.latest(userId ?? ''),
    enabled: userId !== null,
    queryFn: async (): Promise<ImportSummary | null> => {
      const { data, error } = await supabase
        .from('imports')
        .select('id, source, status, total, created_at')
        .eq('user_id', userId as string)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!data) return null;
      const { count, error: countError } = await supabase
        .from('import_items')
        .select('position', { count: 'exact', head: true })
        .eq('import_id', data.id);
      if (countError) throw countError;
      return { ...data, added: count ?? 0 };
    },
  });
}

export type ImportProblem = Pick<
  Tables<'import_items'>,
  'position' | 'title' | 'author' | 'status'
>;

// Books we couldn't find (or place), for searching by hand.
export function useImportProblems(importId: string | null) {
  return useQuery({
    queryKey: importKeys.problems(importId ?? ''),
    enabled: importId !== null,
    queryFn: async (): Promise<ImportProblem[]> => {
      const { data, error } = await supabase
        .from('import_items')
        .select('position, title, author, status')
        .eq('import_id', importId as string)
        .in('status', ['not_found', 'failed'])
        .order('position')
        .limit(1000);
      if (error) throw error;
      return data;
    },
  });
}

export function startImport(source: ImportSource, total: number): Promise<string> {
  return callFunction<{ importId: string }>('import', { action: 'start', source, total }).then(
    (r) => r.importId,
  );
}

// Batches of at most IMPORT_BATCH rows and about IMPORT_BATCH_BYTES of JSON (long reviews).
export function batches(rows: ImportRow[]): ImportRow[][] {
  const result: ImportRow[][] = [];
  let current: ImportRow[] = [];
  let bytes = 0;
  for (const row of rows) {
    const size = JSON.stringify(row).length;
    if (
      current.length > 0 &&
      (current.length >= IMPORT_BATCH || bytes + size > IMPORT_BATCH_BYTES)
    ) {
      result.push(current);
      current = [];
      bytes = 0;
    }
    current.push(row);
    bytes += size;
  }
  if (current.length > 0) result.push(current);
  return result;
}

export function addRows(importId: string, rows: ImportRow[]): Promise<number> {
  return callFunction<{ added: number }>('import', { action: 'add', importId, rows }).then(
    (r) => r.added,
  );
}

export function processImport(importId: string): Promise<ImportProgress> {
  return callFunction<ImportProgress>('import', { action: 'process', importId });
}

export function cancelImport(importId: string): Promise<ImportProgress> {
  return callFunction<ImportProgress>('import', { action: 'cancel', importId });
}

// After an import moves on: shelves, reads, rankings to do and stats all changed.
export function useRefreshAfterImport() {
  const queryClient = useQueryClient();
  return () => {
    invalidateActivity(queryClient);
    void queryClient.invalidateQueries({ queryKey: libraryKeys.all });
    void queryClient.invalidateQueries({ queryKey: importKeys.all });
  };
}

// Rows done with (imported, already there, not found, failed or skipped).
export function settled(progress: ImportProgress): number {
  return Object.entries(progress.counts)
    .filter(([status]) => status !== 'pending')
    .reduce((sum, [, n]) => sum + n, 0);
}
