// The home feed: my events and those of people I follow, minus mutes (public.home_feed), newest
// first, paged with a (created_at, id) keyset. RLS removes private and blocked content.
import { useInfiniteQuery } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/auth-provider';
import {
  type RawWork,
  OWNER_COVER,
  toSummary,
  WORK_SUMMARY,
  type WorkSummary,
} from '@/features/library/queries';
import type { PersonSummary } from '@/features/social/queries';
import type { Enums } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export const FEED_PAGE_SIZE = 20;

export const feedKeys = {
  all: ['feed'] as const,
  home: (viewer: string | null) => ['feed', 'home', viewer] as const,
};

export type FeedRead = {
  id: string;
  rating: number | null;
  review: string | null;
  has_spoilers: boolean;
  is_reread: boolean;
};

export type RankedPayload = { bucket: Enums<'rank_bucket'>; rank: number; score: number | null };

export type FeedItem = {
  id: string;
  type: Enums<'feed_event_type'>;
  createdAt: string;
  actor: PersonSummary;
  work: WorkSummary | null;
  read: FeedRead | null;
  subject: PersonSummary | null;
  ranked: RankedPayload | null;
};

export type FeedRow = {
  id: string;
  type: Enums<'feed_event_type'>;
  created_at: string;
  payload: unknown;
  actor: PersonSummary | null;
  subject: PersonSummary | null;
  cover: string | null;
  works: RawWork | null;
  reads: FeedRead | null;
};

const SELECT = [
  'id, type, created_at, payload',
  'actor:profiles!feed_events_actor_id_fkey(id, username, display_name, avatar_path)',
  'subject:profiles!feed_events_subject_user_id_fkey(id, username, display_name, avatar_path)',
  OWNER_COVER,
  WORK_SUMMARY,
  'reads(id, rating, review, has_spoilers, is_reread)',
].join(', ');

export type FeedCursor = { createdAt: string; id: string };

function isRankedPayload(value: unknown): value is RankedPayload {
  return typeof value === 'object' && value !== null && 'rank' in value && 'bucket' in value;
}

// Rows the viewer can't fully see (an actor hidden since, a book removed) are dropped.
export function toFeedItem(row: FeedRow): FeedItem | null {
  if (!row.actor?.username) return null;
  if (row.type === 'followed' ? !row.subject : !row.works) return null;
  return {
    id: row.id,
    type: row.type,
    createdAt: row.created_at,
    actor: row.actor,
    work: row.works ? toSummary(row.works, row.cover) : null,
    read: row.reads,
    subject: row.subject,
    ranked: row.type === 'ranked' && isRankedPayload(row.payload) ? row.payload : null,
  };
}

export type FeedPage = { items: FeedItem[]; next: FeedCursor | null };

export function useHomeFeed() {
  const viewer = useUserId();
  return useInfiniteQuery({
    queryKey: feedKeys.home(viewer),
    enabled: viewer !== null,
    initialPageParam: null as FeedCursor | null,
    queryFn: async ({ pageParam }): Promise<FeedPage> => {
      let query = supabase
        .from('home_feed')
        .select(SELECT)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(FEED_PAGE_SIZE);
      if (pageParam) {
        const at = `"${pageParam.createdAt}"`;
        query = query.or(`created_at.lt.${at},and(created_at.eq.${at},id.lt.${pageParam.id})`);
      }
      const { data, error } = await query.returns<FeedRow[]>();
      if (error) throw error;
      const last = data.at(-1);
      return {
        items: data.flatMap((row) => toFeedItem(row) ?? []),
        next:
          data.length === FEED_PAGE_SIZE && last
            ? { createdAt: last.created_at, id: last.id }
            : null,
      };
    },
    getNextPageParam: (page) => page.next,
  });
}
