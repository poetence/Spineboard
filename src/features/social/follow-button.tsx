import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { LoadError } from '@/components/ui/load-error';
import { errorMessage } from '@/lib/error-message';
import { haptics } from '@/lib/haptics';
import { space } from '@/theme';

import { useFollow, useRelationship } from './queries';

// Follow / Request to follow / Follow back → Requested (tap twice to cancel) → Following (tap
// twice to unfollow). Undoing takes a second tap, so a stray tap can't unfollow someone.
export function FollowButton({ userId, isPrivate }: { userId: string; isPrivate: boolean }) {
  const { t } = useTranslation();
  const relationship = useRelationship(userId);
  const follow = useFollow();
  const [confirming, setConfirming] = useState(false);

  if (!relationship.data) {
    if (relationship.isError) {
      return <LoadError error={relationship.error} onRetry={() => void relationship.refetch()} />;
    }
    return <Button variant="secondary" label={t('social.follow')} onPress={() => {}} loading />;
  }
  const { following, followsMe } = relationship.data;
  const busy = follow.isPending || relationship.isFetching;

  function run(action: 'follow' | 'unfollow') {
    setConfirming(false);
    haptics.tap();
    follow.mutate({ userId, action });
  }

  let button;
  if (following === 'none') {
    button = (
      <Button
        label={
          isPrivate
            ? t('social.requestFollow')
            : followsMe === 'accepted'
              ? t('social.followBack')
              : t('social.follow')
        }
        onPress={() => run('follow')}
        loading={busy}
      />
    );
  } else if (confirming) {
    button = (
      <Button
        variant="danger"
        label={
          following === 'pending' ? t('social.cancelRequestConfirm') : t('social.unfollowConfirm')
        }
        onPress={() => run('unfollow')}
        loading={busy}
      />
    );
  } else {
    button = (
      <Button
        variant="secondary"
        label={following === 'pending' ? t('social.requested') : t('social.following')}
        accessibilityHint={
          following === 'pending' ? t('social.cancelRequestHint') : t('social.unfollowHint')
        }
        onPress={() => setConfirming(true)}
        loading={busy}
      />
    );
  }

  return (
    <View style={styles.wrap}>
      {button}
      {follow.error ? <FormMessage message={errorMessage(t, follow.error)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ wrap: { gap: space.sm } });
