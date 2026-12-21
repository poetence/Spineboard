import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { ProfileLibrary } from '@/features/library/profile-library';
import { useShelfCounts } from '@/features/library/queries';
import { useMyProfile } from '@/features/profile/queries';
import { useMyRankedBooks } from '@/features/ranking/queries';
import { ProfileHeader } from '@/features/social/profile-header';
import { ProfileStats } from '@/features/social/profile-stats';
import { useFollowRequests } from '@/features/social/queries';
import { formatNumber } from '@/i18n/format';
import { space } from '@/theme';

export default function Profile() {
  const { t } = useTranslation();
  const { data: profile } = useMyProfile();
  const counts = useShelfCounts(profile?.id ?? null);
  const ranked = useMyRankedBooks();
  const requests = useFollowRequests();
  if (!profile?.username) return null;
  // Counts appear once loaded: a "0" while loading (or after a failure) would be wrong.
  const read = counts.data?.read;
  const rankedCount = ranked.data?.length;
  const pending = requests.data?.length ?? 0;

  return (
    <Screen>
      <ProfileHeader profile={{ ...profile, username: profile.username }} showCounts>
        <View style={styles.row}>
          {read === undefined ? null : (
            <AppText variant="label" color="fadedInk">
              {t('profile.booksRead', { count: read, formatted: formatNumber(read) })}
            </AppText>
          )}
          {rankedCount === undefined ? null : (
            <AppText variant="label" color="fadedInk">
              {t('profile.booksRanked', {
                count: rankedCount,
                formatted: formatNumber(rankedCount),
              })}
            </AppText>
          )}
        </View>
        {pending > 0 ? (
          <Button
            label={t('social.requestsCount', { count: pending, formatted: formatNumber(pending) })}
            onPress={() => router.push('/requests')}
          />
        ) : null}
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
      </ProfileHeader>

      <ProfileStats userId={profile.id} />
      <ProfileLibrary userId={profile.id} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xl },
  actions: { gap: space.sm },
});
