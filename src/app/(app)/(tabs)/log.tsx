// The Log tab: what you're reading now, one tap from finishing it, plus a way in to log
// anything else.
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { LinkRow } from '@/components/ui/link-row';
import { LoadError } from '@/components/ui/load-error';
import { Screen } from '@/components/ui/screen';
import { behind, LAMP_SPACE, Spotlight } from '@/components/ui/spotlight';
import { useUserId } from '@/features/auth/auth-provider';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { useOpenBook } from '@/features/books/open-book';
import { useReadingSince, useShelf, type WorkSummary } from '@/features/library/queries';
import { WorkLine } from '@/features/library/shelf-grid';
import { formatDate } from '@/i18n/format';
import { dateFromIso } from '@/lib/dates';
import { space, useColors } from '@/theme';

export default function Log() {
  const { t } = useTranslation();
  const colors = useColors();
  const userId = useUserId();
  const reading = useShelf(userId, 'reading');
  // Extra detail: without it the books still show, just undated.
  const since = useReadingSince(userId);
  const [first, ...rest] = reading.data ?? [];

  const started = (work: WorkSummary) => {
    const date = since.data?.[work.id];
    return date
      ? t('library.startedLine', { date: formatDate(dateFromIso(date), { dateStyle: 'medium' }) })
      : null;
  };

  return (
    <Screen inTabs>
      <AppText variant="title" accessibilityRole="header">
        {t('tabs.log')}
      </AppText>
      <Button label={t('log.findBook')} onPress={() => router.push('/search')} />

      {reading.isPending ? (
        <ActivityIndicator color={colors.accent} accessibilityLabel={t('common.loading')} />
      ) : reading.isError && !reading.data ? (
        <LoadError error={reading.error} onRetry={() => void reading.refetch()} />
      ) : first ? (
        <View style={behind}>
          <AppText variant="heading" accessibilityRole="header">
            {t('log.currentlyReading')}
          </AppText>
          <CurrentBook work={first.work} started={started(first.work)} />
          {rest.map(({ work }) => (
            <View key={work.id} style={[styles.row, { borderColor: colors.rule }]}>
              <WorkLine work={work} note={started(work)}>
                <FinishButton work={work} />
              </WorkLine>
            </View>
          ))}
        </View>
      ) : (
        <EmptyState title={t('log.emptyTitle')} body={t('log.emptyBody')} />
      )}

      <View style={styles.import}>
        <LinkRow label={t('log.importLibrary')} onPress={() => router.push('/import')} />
      </View>
    </Screen>
  );
}

// The book you picked up most recently, large and lit.
function CurrentBook({ work, started }: { work: WorkSummary; started: string | null }) {
  const { t } = useTranslation();
  const openBook = useOpenBook();
  return (
    <View style={[styles.current, behind]}>
      <Pressable
        onPress={() => openBook(work.id)}
        accessibilityRole="button"
        accessibilityLabel={
          work.author
            ? t('books.openBookBy', { title: work.title, author: work.author })
            : t('books.openBook', { title: work.title })
        }
        style={behind}
      >
        <Spotlight>
          <BookCover
            title={work.title}
            author={work.author}
            cover={olCover(work.cover_id)}
            width={132}
            natural
          />
        </Spotlight>
      </Pressable>
      <View>
        <AppText variant="title" numberOfLines={3} style={styles.center}>
          {work.title}
        </AppText>
        {work.author ? (
          <AppText color="mutedInk" numberOfLines={1} style={styles.center}>
            {work.author}
          </AppText>
        ) : null}
        {started ? (
          <AppText variant="caption" color="mutedInk" style={styles.center}>
            {started}
          </AppText>
        ) : null}
      </View>
      <View style={styles.finish}>
        <FinishButton work={work} />
      </View>
    </View>
  );
}

function FinishButton({ work }: { work: WorkSummary }) {
  const { t } = useTranslation();
  return (
    <Button
      variant="secondary"
      label={t('log.finish')}
      accessibilityLabel={t('log.finishLabel', { title: work.title })}
      onPress={() => router.push({ pathname: '/log-read', params: { workId: work.id } })}
    />
  );
}

const styles = StyleSheet.create({
  current: {
    alignItems: 'center',
    gap: space.lg,
    paddingTop: LAMP_SPACE + space.md,
    paddingBottom: space.xl,
  },
  center: { textAlign: 'center' },
  finish: { width: 200, maxWidth: '100%' },
  row: { paddingVertical: space.lg, borderTopWidth: StyleSheet.hairlineWidth },
  import: { marginTop: 'auto' },
});
