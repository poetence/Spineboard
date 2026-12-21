// The "you and this book" part of the book page: shelf, log button, your reads, and other
// readers' reviews (spoilers hidden).
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { LoadError } from '@/components/ui/load-error';
import { errorMessage } from '@/lib/error-message';
import { haptics } from '@/lib/haptics';
import { space } from '@/theme';

import { useMyReadsForWork, useMyShelfEntry, useSetShelf, useWorkReviews } from './queries';
import { ReadRow } from './read-row';
import { ShelfPicker } from './shelf-picker';

export function BookLibrarySection({ workId }: { workId: string }) {
  const { t } = useTranslation();
  const shelf = useMyShelfEntry(workId);
  const reads = useMyReadsForWork(workId);
  const setShelf = useSetShelf();
  const inProgress = reads.data?.find((r) => r.status === 'in_progress');

  const openLog = (readId?: string) =>
    router.push({ pathname: '/log-read', params: readId ? { workId, readId } : { workId } });

  // Without your shelf and reads, the picker would claim the book isn't shelved.
  const failed = [shelf, reads].find((q) => q.isError && q.data === undefined);
  if (failed) {
    return (
      <LoadError
        error={failed.error}
        onRetry={() => {
          void shelf.refetch();
          void reads.refetch();
        }}
      />
    );
  }

  return (
    <View style={styles.section}>
      <ShelfPicker
        value={shelf.data?.status ?? null}
        busy={setShelf.isPending}
        onChange={(status) => {
          haptics.tap();
          setShelf.mutate({ workId, status });
        }}
      />
      <FormMessage message={setShelf.error ? errorMessage(t, setShelf.error) : null} />
      <Button
        label={inProgress ? t('library.finishReading') : t('library.logRead')}
        onPress={() => openLog()}
      />

      {reads.data && reads.data.length > 0 ? (
        <View>
          <AppText variant="heading" accessibilityRole="header">
            {t('library.yourReads')}
          </AppText>
          {reads.data.map((read) => (
            <ReadRow key={read.id} read={read} onEdit={() => openLog(read.id)} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

export function BookReviewsSection({ workId }: { workId: string }) {
  const { t } = useTranslation();
  const reviews = useWorkReviews(workId);
  if (reviews.isError && !reviews.data) {
    return <LoadError error={reviews.error} onRetry={() => void reviews.refetch()} />;
  }
  if (!reviews.data || reviews.data.length === 0) return null;
  return (
    <View>
      <AppText variant="heading" accessibilityRole="header">
        {t('library.reviews')}
      </AppText>
      {reviews.data.map((review) => (
        <ReadRow
          key={review.id}
          read={review}
          title={
            review.profile?.display_name ??
            (review.profile?.username ? `@${review.profile.username}` : null)
          }
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
});
