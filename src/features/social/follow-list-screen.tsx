import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';

import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormMessage } from '@/components/ui/form-message';
import { LoadError } from '@/components/ui/load-error';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/auth-provider';
import { errorMessage } from '@/lib/error-message';

import { displayName } from './names';
import { PersonRow } from './person-row';
import { useFollow, useFollowList, useProfileByUsername } from './queries';

// Someone's followers or the people they follow. On your own followers list you can remove a
// follower (two taps).
export function FollowListScreen({ which }: { which: 'followers' | 'following' }) {
  const { t } = useTranslation();
  const { username } = useLocalSearchParams<{ username: string }>();
  const viewer = useUserId();
  const profile = useProfileByUsername(username ?? '');
  const list = useFollowList(profile.data?.id, which);
  const remove = useFollow();
  const [confirming, setConfirming] = useState<string | null>(null);
  const mine = profile.data?.id === viewer;

  // The list only runs once the profile is found, so settle the profile first: a missing or
  // hidden profile (or a failed lookup) would otherwise leave the list pending forever.
  if (profile.isError && profile.data === undefined) {
    return (
      <Screen centered underHeader>
        <LoadError error={profile.error} onRetry={() => void profile.refetch()} />
      </Screen>
    );
  }
  if (profile.data === null) {
    return (
      <Screen centered underHeader>
        <EmptyState title={t('social.notFoundTitle')} body={t('social.notFoundBody')} />
      </Screen>
    );
  }
  if (list.isError && !list.data) {
    return (
      <Screen centered underHeader>
        <LoadError error={list.error} onRetry={() => void list.refetch()} />
      </Screen>
    );
  }
  if (profile.isPending || list.isPending) {
    return (
      <Screen centered underHeader>
        <ActivityIndicator accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }
  const people = list.data ?? [];
  if (people.length === 0) {
    return (
      <Screen centered underHeader>
        <EmptyState
          title={
            which === 'followers' ? t('social.noFollowersTitle') : t('social.noFollowingTitle')
          }
          body={which === 'followers' ? t('social.noFollowersBody') : t('social.noFollowingBody')}
        />
      </Screen>
    );
  }
  return (
    <Screen underHeader>
      {remove.error ? <FormMessage message={errorMessage(t, remove.error)} /> : null}
      {people.map((person) => (
        <PersonRow key={person.id} person={person}>
          {mine && which === 'followers' ? (
            <Button
              variant={confirming === person.id ? 'danger' : 'ghost'}
              label={confirming === person.id ? t('social.removeConfirm') : t('social.remove')}
              accessibilityHint={t('social.removeHint', { name: displayName(person) })}
              loading={remove.isPending && remove.variables?.userId === person.id}
              onPress={() => {
                if (confirming !== person.id) {
                  setConfirming(person.id);
                  return;
                }
                setConfirming(null);
                remove.mutate({ userId: person.id, action: 'remove' });
              }}
            />
          ) : null}
        </PersonRow>
      ))}
    </Screen>
  );
}
