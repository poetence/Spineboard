import type { UpdateProfileInput } from '@shared/schemas/profile';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/auth-provider';
import { callFunction } from '@/lib/api';
import type { Tables } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

export type Profile = Tables<'profiles'>;

export const profileKeys = {
  all: ['profiles'] as const,
  me: (userId: string | null) => ['profiles', 'me', userId] as const,
};

export function isOnboarded(profile: Profile | null | undefined): boolean {
  return Boolean(profile?.username && profile.age_confirmed_at);
}

export function useMyProfile() {
  const userId = useUserId();
  return useQuery({
    queryKey: profileKeys.me(userId),
    enabled: userId !== null,
    queryFn: async (): Promise<Profile> => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId as string)
        .single();
      if (error) throw error;
      return data;
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: (patch: UpdateProfileInput) =>
      callFunction<{ profile: Profile }>('update-profile', patch).then((r) => r.profile),
    onSuccess: (profile) => {
      queryClient.setQueryData(profileKeys.me(userId), profile);
    },
  });
}

export function useDeleteAccount() {
  return useMutation({
    mutationFn: async () => {
      await callFunction('delete-account', { confirm: true });
      // The server session is gone; clear the local one too.
      await supabase.auth.signOut({ scope: 'local' });
    },
  });
}
