// People: profiles by username, follows, requests, blocks, mutes, reports and profile stats.
// Reads go through RLS (blocks and private accounts are enforced in the database); writes go
// through Edge Functions.
import type {
  BlockedAccount,
  FollowInput,
  FollowStatus,
  ReportInput,
} from '@shared/schemas/social';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/auth-provider';
import { callFunction } from '@/lib/api';
import { supabase } from '@/lib/supabase';

import { peopleQuery } from './search';

export type PersonSummary = {
  id: string;
  username: string;
  display_name: string | null;
  avatar_path: string | null;
};

export type PublicProfile = PersonSummary & {
  bio: string | null;
  is_private: boolean;
  created_at: string;
};

const PERSON = 'id, username, display_name, avatar_path';

export const socialKeys = {
  all: ['social'] as const,
  profile: (username: string) => ['social', 'profile', username] as const,
  relationship: (viewer: string | null, userId: string) =>
    ['social', 'relationship', viewer, userId] as const,
  counts: (userId: string) => ['social', 'counts', userId] as const,
  followers: (userId: string) => ['social', 'followers', userId] as const,
  following: (userId: string) => ['social', 'following', userId] as const,
  requests: (viewer: string | null) => ['social', 'requests', viewer] as const,
  blocked: (viewer: string | null) => ['social', 'blocked', viewer] as const,
  muted: (viewer: string | null) => ['social', 'muted', viewer] as const,
  stats: (userId: string, year: number) => ['social', 'stats', userId, year] as const,
  people: (query: string) => ['social', 'people', query] as const,
};

// ---------------------------------------------------------------------------------------------
// Reads

// A profile by username, or null when there's no such (visible) person.
export function useProfileByUsername(username: string) {
  return useQuery({
    queryKey: socialKeys.profile(username),
    enabled: username.length > 0,
    queryFn: async (): Promise<PublicProfile | null> => {
      const { data, error } = await supabase
        .from('profiles')
        .select(`${PERSON}, bio, is_private, created_at`)
        .eq('username', username.toLowerCase())
        .maybeSingle();
      if (error) throw error;
      return data && data.username ? { ...data, username: data.username } : null;
    },
  });
}

export type Relationship = {
  // My follow of them, and theirs of me.
  following: FollowStatus;
  followsMe: FollowStatus;
  muted: boolean;
};

export function useRelationship(userId: string | undefined) {
  const viewer = useUserId();
  return useQuery({
    queryKey: socialKeys.relationship(viewer, userId ?? ''),
    enabled: viewer !== null && userId !== undefined && userId !== viewer,
    queryFn: async (): Promise<Relationship> => {
      const me = viewer as string;
      const them = userId as string;
      const [follows, mutes] = await Promise.all([
        supabase
          .from('follows')
          .select('follower_id, followee_id, status')
          .or(
            `and(follower_id.eq.${me},followee_id.eq.${them}),and(follower_id.eq.${them},followee_id.eq.${me})`,
          ),
        supabase.from('mutes').select('muted_id').eq('muter_id', me).eq('muted_id', them),
      ]);
      if (follows.error) throw follows.error;
      if (mutes.error) throw mutes.error;
      const mine = follows.data.find((f) => f.follower_id === me);
      const theirs = follows.data.find((f) => f.follower_id === them);
      return {
        following: mine?.status ?? 'none',
        followsMe: theirs?.status ?? 'none',
        muted: mutes.data.length > 0,
      };
    },
  });
}

export type FollowCounts = { followers: number; following: number };

export function useFollowCounts(userId: string | undefined) {
  return useQuery({
    queryKey: socialKeys.counts(userId ?? ''),
    enabled: userId !== undefined,
    queryFn: async (): Promise<FollowCounts> => {
      const count = (column: 'followee_id' | 'follower_id') =>
        supabase
          .from('follows')
          .select('follower_id', { count: 'exact', head: true })
          .eq(column, userId as string)
          .eq('status', 'accepted');
      const [followers, following] = await Promise.all([
        count('followee_id'),
        count('follower_id'),
      ]);
      if (followers.error) throw followers.error;
      if (following.error) throw following.error;
      return { followers: followers.count ?? 0, following: following.count ?? 0 };
    },
  });
}

type FollowRow = { created_at: string; person: PersonSummary | null };

function people(rows: FollowRow[]): PersonSummary[] {
  return rows.flatMap((r) => (r.person ? [r.person] : []));
}

export function useFollowList(userId: string | undefined, which: 'followers' | 'following') {
  return useQuery({
    queryKey:
      which === 'followers'
        ? socialKeys.followers(userId ?? '')
        : socialKeys.following(userId ?? ''),
    enabled: userId !== undefined,
    queryFn: async (): Promise<PersonSummary[]> => {
      const embed =
        which === 'followers'
          ? `person:profiles!follows_follower_id_fkey(${PERSON})`
          : `person:profiles!follows_followee_id_fkey(${PERSON})`;
      const { data, error } = await supabase
        .from('follows')
        .select(`created_at, ${embed}`)
        .eq(which === 'followers' ? 'followee_id' : 'follower_id', userId as string)
        .eq('status', 'accepted')
        .order('created_at', { ascending: false })
        .limit(500)
        .returns<FollowRow[]>();
      if (error) throw error;
      return people(data);
    },
  });
}

// People asking to follow me (private accounts only ever have these).
export function useFollowRequests() {
  const viewer = useUserId();
  return useQuery({
    queryKey: socialKeys.requests(viewer),
    enabled: viewer !== null,
    queryFn: async (): Promise<PersonSummary[]> => {
      const { data, error } = await supabase
        .from('follows')
        .select(`created_at, person:profiles!follows_follower_id_fkey(${PERSON})`)
        .eq('followee_id', viewer as string)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .returns<FollowRow[]>();
      if (error) throw error;
      return people(data);
    },
  });
}

export function useMutedAccounts() {
  const viewer = useUserId();
  return useQuery({
    queryKey: socialKeys.muted(viewer),
    enabled: viewer !== null,
    queryFn: async (): Promise<PersonSummary[]> => {
      const { data, error } = await supabase
        .from('mutes')
        .select(`created_at, person:profiles!mutes_muted_id_fkey(${PERSON})`)
        .eq('muter_id', viewer as string)
        .order('created_at', { ascending: false })
        .returns<FollowRow[]>();
      if (error) throw error;
      return people(data);
    },
  });
}

// RLS hides blocked people's profiles from the blocker too, so the list comes from the server.
export function useBlockedAccounts() {
  const viewer = useUserId();
  return useQuery({
    queryKey: socialKeys.blocked(viewer),
    enabled: viewer !== null,
    queryFn: () =>
      callFunction<{ accounts: BlockedAccount[] }>('block', { action: 'list' }).then(
        (r) => r.accounts,
      ),
  });
}

export type ProfileStats = {
  year: number;
  books_this_year: number;
  pages_this_year: number;
  books_read: number;
  average_rating: number | null;
  ratings_count: number;
  top_authors: { id: string; name: string; books: number }[];
  ranked_count: number;
  bucket_counts: { loved: number; fine: number; disliked: number };
  // Eleven bins (0–0.9 … 9–9.9, 10), or null until scores are visible.
  score_distribution: number[] | null;
};

export function useProfileStats(userId: string | undefined, year = new Date().getFullYear()) {
  return useQuery({
    queryKey: socialKeys.stats(userId ?? '', year),
    enabled: userId !== undefined,
    queryFn: async (): Promise<ProfileStats> => {
      const { data, error } = await supabase.rpc('profile_stats', {
        p_user_id: userId as string,
        p_year: year,
      });
      if (error) throw error;
      // Shape defined by public.profile_stats (pgTAP-tested).
      return data as unknown as ProfileStats;
    },
  });
}

export function usePeopleSearch(query: string) {
  const viewer = useUserId();
  const pattern = peopleQuery(query);
  return useQuery({
    queryKey: socialKeys.people(pattern ?? ''),
    enabled: pattern !== null,
    queryFn: async (): Promise<PersonSummary[]> => {
      let request = supabase
        .from('profiles')
        .select(PERSON)
        .not('username', 'is', null)
        .or(`username.ilike.*${pattern}*,display_name.ilike.*${pattern}*`)
        .order('username')
        .limit(25);
      if (viewer) request = request.neq('id', viewer);
      const { data, error } = await request;
      if (error) throw error;
      return data.flatMap((p) => (p.username ? [{ ...p, username: p.username }] : []));
    },
  });
}

// ---------------------------------------------------------------------------------------------
// Writes

function useInvalidateSocial() {
  const queryClient = useQueryClient();
  // Follows, blocks and mutes change what the feed and profiles show.
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: socialKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['feed'] }),
    ]);
}

export function useFollow() {
  const invalidate = useInvalidateSocial();
  return useMutation({
    mutationFn: (input: FollowInput) =>
      callFunction<{ status: FollowStatus }>('follow', input).then((r) => r.status),
    onSettled: invalidate,
  });
}

export function useSetBlock() {
  const invalidate = useInvalidateSocial();
  return useMutation({
    mutationFn: ({ userId, blocked }: { userId: string; blocked: boolean }) =>
      callFunction<{ blocked: boolean }>('block', {
        action: blocked ? 'block' : 'unblock',
        userId,
      }).then((r) => r.blocked),
    onSettled: invalidate,
  });
}

export function useSetMute() {
  const invalidate = useInvalidateSocial();
  return useMutation({
    mutationFn: ({ userId, muted }: { userId: string; muted: boolean }) =>
      callFunction<{ muted: boolean }>('mute', { userId, muted }).then((r) => r.muted),
    onSettled: invalidate,
  });
}

export function useReport() {
  return useMutation({
    mutationFn: (input: ReportInput) =>
      callFunction<{ reportId: string }>('report', input).then((r) => r.reportId),
  });
}
