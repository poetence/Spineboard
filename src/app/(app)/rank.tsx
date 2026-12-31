// Rank (or re-rank) one book: /rank?workId=…&rating=… (rating, if given, suggests a bucket).
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';

import { LoadError } from '@/components/ui/load-error';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { useWork } from '@/features/books/queries';
import { useUserId } from '@/features/auth/auth-provider';
import { useMyReadsForWork, useOwnerCover } from '@/features/library/queries';
import { useMyRankedBooks, useRankingVersion } from '@/features/ranking/queries';
import { RankFlow } from '@/features/ranking/rank-flow';
import { useColors } from '@/theme';

export default function RankScreen() {
  const { t } = useTranslation();
  const colors = useColors();
  const { workId, rating } = useLocalSearchParams<{ workId: string; rating?: string }>();
  const work = useWork(workId);
  const ranked = useMyRankedBooks();
  const version = useRankingVersion();
  const reads = useMyReadsForWork(workId);
  // The cover you chose for it (optional: the book's default until it loads).
  const cover = useOwnerCover(useUserId(), workId);

  // Keep the flow mounted once we have data: a failed background refetch (TanStack keeps the
  // old data and sets isError) must not throw away the user's answers or their result.
  if (work.data === undefined || ranked.data === undefined || version.data === undefined) {
    const failed =
      (work.isError && work.data === undefined) ||
      (ranked.isError && ranked.data === undefined) ||
      (version.isError && version.data === undefined);
    return (
      <Screen centered underHeader>
        {failed ? (
          <LoadError
            error={work.error ?? ranked.error ?? version.error}
            onRetry={() => {
              void work.refetch();
              void ranked.refetch();
              void version.refetch();
            }}
          />
        ) : (
          <ActivityIndicator color={colors.oxblood} accessibilityLabel={t('common.loading')} />
        )}
      </Screen>
    );
  }
  if (work.data === null) {
    return (
      <Screen centered underHeader>
        <EmptyState title={t('books.notFoundTitle')} body={t('books.notFoundBody')} />
      </Screen>
    );
  }
  // The suggestion can wait for the reads (it's optional, so their errors don't block).
  if (reads.isPending) {
    return (
      <Screen centered underHeader>
        <ActivityIndicator color={colors.oxblood} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }

  // The rating just given (from the log sheet), else the latest rated, finished read.
  const fromParam = rating ? Number(rating) : NaN;
  const lastRated = reads.data?.find((r) => r.status === 'finished' && r.rating !== null)?.rating;
  const ratingNumber = Number.isFinite(fromParam) ? fromParam : Number(lastRated ?? NaN);
  return (
    <RankFlow
      key={workId}
      subject={{
        id: work.data.id,
        title: work.data.title,
        cover_id: cover.data ?? work.data.default_cover_id,
        author: work.data.authors[0]?.name ?? null,
      }}
      ranked={ranked.data}
      version={version.data}
      rating={Number.isFinite(ratingNumber) ? ratingNumber : null}
      reload={async () => {
        const [list, v] = await Promise.all([ranked.refetch(), version.refetch()]);
        // A failed refetch still carries the old data; retrying with it would only conflict again.
        if (list.isError || v.isError || !list.data || v.data === undefined) return null;
        return { ranked: list.data, version: v.data };
      }}
    />
  );
}
