import { router, useLocalSearchParams } from 'expo-router';
import type { GenerateMetadataFunction } from 'expo-router/server';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormMessage } from '@/components/ui/form-message';
import { LoadError } from '@/components/ui/load-error';
import { Screen } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { useUserId } from '@/features/auth/auth-provider';
import { BookLinks } from '@/features/books/open-book';
import { ProfileLibrary } from '@/features/library/profile-library';
import { useRankedBooks } from '@/features/ranking/queries';
import { RankedBooks } from '@/features/ranking/ranked-books';
import { WallPreview } from '@/features/ranking/wall-preview';
import { FollowButton } from '@/features/social/follow-button';
import { displayName } from '@/features/social/names';
import { ProfileHeader } from '@/features/social/profile-header';
import { ProfileStats } from '@/features/social/profile-stats';
import {
  type PublicProfile,
  useProfileByUsername,
  useRelationship,
  useSetBlock,
  useSetMute,
} from '@/features/social/queries';
import { fetchPerson, profileMetadata, requestUrl } from '@/features/share/metadata';
import { errorMessage } from '@/lib/error-message';
import { space, useColors } from '@/theme';

// Link previews (web server output only).
export const generateMetadata: GenerateMetadataFunction = async (request, params) =>
  profileMetadata(await fetchPerson(String(params.username ?? '')), requestUrl(request));

export default function PersonScreen() {
  const { t } = useTranslation();
  const { username } = useLocalSearchParams<{ username: string }>();
  const colors = useColors();
  const profile = useProfileByUsername(username ?? '');

  if (profile.isPending) {
    return (
      <Screen centered underHeader>
        <ActivityIndicator color={colors.accent} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }
  if (profile.isError && !profile.data) {
    return (
      <Screen centered underHeader>
        <LoadError error={profile.error} onRetry={() => void profile.refetch()} />
      </Screen>
    );
  }
  if (!profile.data) {
    return (
      <Screen centered underHeader>
        <EmptyState title={t('social.notFoundTitle')} body={t('social.notFoundBody')} />
      </Screen>
    );
  }
  return <Person profile={profile.data} />;
}

function Person({ profile }: { profile: PublicProfile }) {
  const { t } = useTranslation();
  const viewer = useUserId();
  const isMe = viewer === profile.id;
  const relationship = useRelationship(isMe ? undefined : profile.id);
  const following = relationship.data?.following ?? 'none';
  const canView = isMe || !profile.is_private || following === 'accepted';
  const ranked = useRankedBooks(canView ? profile.id : null);
  const [tab, setTab] = useState<'ranked' | 'library'>('ranked');

  return (
    <Screen underHeader>
      <ProfileHeader profile={profile} showCounts={canView}>
        {relationship.data?.followsMe === 'accepted' ? (
          <AppText variant="caption" color="mutedInk">
            {t('social.followsYou')}
          </AppText>
        ) : null}
        {isMe ? (
          <Button
            variant="secondary"
            label={t('profile.edit')}
            onPress={() => router.push('/profile/edit')}
          />
        ) : viewer ? (
          <FollowButton userId={profile.id} isPrivate={profile.is_private} />
        ) : (
          <Button label={t('social.joinToFollow')} onPress={() => router.push('/sign-up')} />
        )}
      </ProfileHeader>

      {canView ? (
        <BookLinks username={viewer ? null : profile.username}>
          <WallPreview books={ranked.data ?? []} />
          <ProfileStats userId={profile.id} />
          <Segmented
            options={[
              { value: 'ranked', label: t('social.tabs.ranked') },
              { value: 'library', label: t('social.tabs.library') },
            ]}
            value={tab}
            onChange={setTab}
          />
          {tab === 'ranked' ? (
            <Ranked userId={profile.id} />
          ) : (
            <ProfileLibrary userId={profile.id} />
          )}
        </BookLinks>
      ) : (
        <EmptyState
          title={t('social.privateTitle')}
          body={t('social.privateBody', { name: displayName(profile) })}
        />
      )}

      {viewer && !isMe ? (
        <SafetyActions profile={profile} muted={relationship.data?.muted ?? false} />
      ) : null}
    </Screen>
  );
}

function Ranked({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const ranked = useRankedBooks(userId);
  if (ranked.isPending) return <ActivityIndicator accessibilityLabel={t('common.loading')} />;
  if (ranked.isError && !ranked.data) {
    return <LoadError error={ranked.error} onRetry={() => void ranked.refetch()} />;
  }
  if (!ranked.data || ranked.data.length === 0) {
    return <AppText color="mutedInk">{t('social.nothingRanked')}</AppText>;
  }
  return <RankedBooks books={ranked.data} />;
}

// Mute, block and report. Blocking takes a second tap and leaves the page (their profile is
// hidden from you once blocked).
function SafetyActions({ profile, muted }: { profile: PublicProfile; muted: boolean }) {
  const { t } = useTranslation();
  const mute = useSetMute();
  const block = useSetBlock();
  const [confirmBlock, setConfirmBlock] = useState(false);
  const name = displayName(profile);
  const error = mute.error ?? block.error;

  return (
    <View style={styles.safety}>
      <View style={styles.safetyRow}>
        <TextAction
          label={muted ? t('social.unmute') : t('social.mute')}
          hint={t('social.muteHint', { name })}
          onPress={() => mute.mutate({ userId: profile.id, muted: !muted })}
        />
        <TextAction
          label={confirmBlock ? t('social.blockConfirm', { name }) : t('social.block')}
          hint={t('social.blockHint', { name })}
          danger={confirmBlock}
          onPress={() => {
            if (!confirmBlock) {
              setConfirmBlock(true);
              return;
            }
            block.mutate(
              { userId: profile.id, blocked: true },
              { onSuccess: () => (router.canGoBack() ? router.back() : router.replace('/')) },
            );
          }}
        />
        <TextAction
          label={t('report.action')}
          hint={t('report.reportProfile', { name })}
          onPress={() =>
            router.push({
              pathname: '/report',
              params: { targetType: 'profile', targetId: profile.id, name },
            })
          }
        />
      </View>
      {error ? <FormMessage message={errorMessage(t, error)} /> : null}
    </View>
  );
}

function TextAction({
  label,
  hint,
  onPress,
  danger = false,
}: {
  label: string;
  hint: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityHint={hint}
      hitSlop={space.sm}
    >
      <AppText variant="label" color={danger ? 'danger' : 'mutedInk'}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safety: { gap: space.sm, paddingTop: space.xl },
  safetyRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xl },
});
