import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { formatNumber } from '@/i18n/format';
import { useTextWidth } from '@/hooks/use-text-width';
import { space, useColors } from '@/theme';

import { Avatar } from './avatar';
import { displayName } from './names';
import { type PublicProfile, useFollowCounts } from './queries';

type Props = {
  profile: Pick<
    PublicProfile,
    'id' | 'username' | 'display_name' | 'avatar_path' | 'bio' | 'is_private'
  >;
  // Whether the viewer may see this person's follows (their own, public, or followed).
  showCounts: boolean;
  children?: ReactNode;
};

// Avatar, names, private badge, bio and follower counts; actions go in `children`.
export function ProfileHeader({ profile, showCounts, children }: Props) {
  const { t } = useTranslation();
  const colors = useColors();
  const textWidth = useTextWidth();
  const counts = useFollowCounts(showCounts ? profile.id : undefined);
  const name = displayName(profile);

  return (
    <View style={styles.container}>
      <View style={styles.top}>
        <Avatar name={name} path={profile.avatar_path} size={72} />
        <View style={[styles.names, textWidth(170)]}>
          <AppText variant="title" accessibilityRole="header">
            {name}
          </AppText>
          {profile.display_name ? <AppText color="mutedInk">@{profile.username}</AppText> : null}
          {profile.is_private ? (
            <AppText variant="caption" color="accent">
              {t('profile.privateBadge')}
            </AppText>
          ) : null}
        </View>
      </View>
      {profile.bio ? <AppText>{profile.bio}</AppText> : null}
      {showCounts && counts.data ? (
        <View style={[styles.counts, { borderColor: colors.rule }]}>
          <CountLink
            label={t('social.followersCount', {
              count: counts.data.followers,
              formatted: formatNumber(counts.data.followers),
            })}
            onPress={() =>
              router.push({
                pathname: '/u/[username]/followers',
                params: { username: profile.username },
              })
            }
          />
          <CountLink
            label={t('social.followingCount', {
              count: counts.data.following,
              formatted: formatNumber(counts.data.following),
            })}
            onPress={() =>
              router.push({
                pathname: '/u/[username]/following',
                params: { username: profile.username },
              })
            }
          />
        </View>
      ) : null}
      {children}
    </View>
  );
}

function CountLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="link" hitSlop={space.sm}>
      <AppText variant="label">{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.md },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.lg },
  names: { gap: space.xxs },
  counts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.xl,
    rowGap: space.md,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
