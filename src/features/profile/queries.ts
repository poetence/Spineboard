import {
  AVATAR_CONTENT_TYPE,
  type AvatarInput,
  type UpdateProfileInput,
} from '@shared/schemas/profile';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useUserId } from '@/features/auth/auth-provider';
import { callFunction } from '@/lib/api';
import type { Tables } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';

import type { AvatarImage } from './avatar-image';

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

// After a photo change: my profile, and everywhere my avatar shows (profiles, lists, the feed).
function useAvatarChanged() {
  const queryClient = useQueryClient();
  const userId = useUserId();
  return (profile: Profile) => {
    queryClient.setQueryData(profileKeys.me(userId), profile);
    void queryClient.invalidateQueries({ queryKey: ['social'] });
    void queryClient.invalidateQueries({ queryKey: ['feed'] });
  };
}

// A new profile photo (JPEG bytes from pickAvatarImage): the avatar function picks the path and
// signs an upload URL, the photo goes straight to Storage, then the function checks and records it.
export function useSetAvatar() {
  const onChanged = useAvatarChanged();
  return useMutation({
    mutationFn: async ({ bytes, format }: AvatarImage) => {
      const { path, token } = await callFunction<{ path: string; token: string }>('avatar', {
        action: 'prepare',
        format,
      } satisfies AvatarInput);
      const { error } = await supabase.storage
        .from('avatars')
        .uploadToSignedUrl(path, token, bytes, { contentType: AVATAR_CONTENT_TYPE[format] });
      if (error) throw error;
      const body: AvatarInput = { action: 'set', path };
      return callFunction<{ profile: Profile }>('avatar', body).then((r) => r.profile);
    },
    onSuccess: onChanged,
  });
}

export function useRemoveAvatar() {
  const onChanged = useAvatarChanged();
  return useMutation({
    mutationFn: () =>
      callFunction<{ profile: Profile }>('avatar', {
        action: 'remove',
      } satisfies AvatarInput).then((r) => r.profile),
    onSuccess: onChanged,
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
