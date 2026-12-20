import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { ProfileLibrary } from '@/features/library/profile-library';
import { useShelfCounts } from '@/features/library/queries';
import { useMyRankedBooks } from '@/features/ranking/queries';
import { useMyProfile } from '@/features/profile/queries';
import { formatNumber } from '@/i18n/format';
import { radius, space, useColors } from '@/theme';

export default function Profile() {
  const { t } = useTranslation();
  const colors = useColors();
  const { data: profile } = useMyProfile();
  const counts = useShelfCounts(profile?.id ?? null);
  const ranked = useMyRankedBooks();
  if (!profile) return null;
  const read = counts.data?.read ?? 0;
  const rankedCount = ranked.data?.length ?? 0;

  const name = profile.display_name ?? profile.username ?? '';
  const initial = name.charAt(0).toUpperCase();

  return (
    <Screen>
      <View style={styles.header}>
        <View
          style={[styles.avatar, { backgroundColor: colors.bottleGreen }]}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <AppText variant="title" style={{ color: colors.paper }}>
            {initial}
          </AppText>
        </View>
        <View style={styles.names}>
          <AppText variant="title" accessibilityRole="header">
            {name}
          </AppText>
          <AppText color="fadedInk">@{profile.username}</AppText>
          {profile.is_private ? (
            <AppText variant="caption" color="oxblood">
              {t('profile.privateBadge')}
            </AppText>
          ) : null}
        </View>
      </View>

      {profile.bio ? <AppText>{profile.bio}</AppText> : null}

      <View style={[styles.stats, { borderColor: colors.rule }]}>
        <AppText variant="label">
          {t('profile.booksRead', { count: read, formatted: formatNumber(read) })}
        </AppText>
        <AppText variant="label">
          {t('profile.booksRanked', { count: rankedCount, formatted: formatNumber(rankedCount) })}
        </AppText>
      </View>

      <View style={styles.actions}>
        <Button
          variant="secondary"
          label={t('profile.edit')}
          onPress={() => router.push('/profile/edit')}
        />
        <Button
          variant="ghost"
          label={t('profile.settings')}
          onPress={() => router.push('/settings')}
        />
      </View>

      <ProfileLibrary userId={profile.id} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  names: { flex: 1, gap: space.xxs },
  stats: {
    flexDirection: 'row',
    gap: space.xl,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  actions: { gap: space.sm },
});
