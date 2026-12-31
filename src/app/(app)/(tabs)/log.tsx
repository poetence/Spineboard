// The Log tab: what you're reading now, one tap from finishing it, plus a way in to log
// anything else.
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError } from '@/components/ui/load-error';
import { Screen } from '@/components/ui/screen';
import { useUserId } from '@/features/auth/auth-provider';
import { useShelf } from '@/features/library/queries';
import { WorkLine } from '@/features/library/shelf-grid';
import { space, useColors } from '@/theme';

export default function Log() {
  const { t } = useTranslation();
  const colors = useColors();
  const userId = useUserId();
  const reading = useShelf(userId, 'reading');

  return (
    <Screen inTabs>
      <AppText variant="title" accessibilityRole="header">
        {t('tabs.log')}
      </AppText>
      <Button
        label={t('log.findBook')}
        variant="secondary"
        onPress={() => router.push('/search')}
      />
      <Button
        variant="ghost"
        label={t('log.importLibrary')}
        onPress={() => router.push('/import')}
      />

      {reading.isPending ? (
        <ActivityIndicator color={colors.accent} accessibilityLabel={t('common.loading')} />
      ) : reading.isError && !reading.data ? (
        <LoadError error={reading.error} onRetry={() => void reading.refetch()} />
      ) : reading.data && reading.data.length > 0 ? (
        <View style={styles.list}>
          <AppText variant="heading" accessibilityRole="header">
            {t('log.currentlyReading')}
          </AppText>
          {reading.data.map(({ work }) => (
            <WorkLine key={work.id} work={work}>
              <Button
                label={t('log.finish')}
                onPress={() => router.push({ pathname: '/log-read', params: { workId: work.id } })}
              />
            </WorkLine>
          ))}
        </View>
      ) : (
        <EmptyState title={t('log.emptyTitle')} body={t('log.emptyBody')} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.md },
});
