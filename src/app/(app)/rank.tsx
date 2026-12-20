// Rank (or re-rank) one book: /rank?workId=…&rating=… (rating, if given, suggests a bucket).
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator } from 'react-native';

import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { useWork } from '@/features/books/queries';
import { useMyReadsForWork } from '@/features/library/queries';
import { useMyRankedBooks, useRankingVersion } from '@/features/ranking/queries';
import { RankFlow } from '@/features/ranking/rank-flow';
import { errorMessage } from '@/lib/error-message';
import { useColors } from '@/theme';

export default function RankScreen() {
  const { t } = useTranslation();
  const colors = useColors();
  const { workId, rating } = useLocalSearchParams<{ workId: string; rating?: string }>();
  const work = useWork(workId);
  const ranked = useMyRankedBooks();
  const version = useRankingVersion();
  const reads = useMyReadsForWork(workId);

  if (work.isPending || ranked.isPending || version.isPending || reads.isPending) {
    return (
      <Screen centered underHeader>
        <ActivityIndicator color={colors.oxblood} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }
  if (work.isError || ranked.isError || version.isError) {
    return (
      <Screen centered underHeader>
        <FormMessage message={errorMessage(t, work.error ?? ranked.error ?? version.error)} />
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
        default_cover_id: work.data.default_cover_id,
        author: work.data.authors[0]?.name ?? null,
      }}
      ranked={ranked.data}
      version={version.data}
      rating={Number.isFinite(ratingNumber) ? ratingNumber : null}
      reload={async () => {
        const [list, v] = await Promise.all([ranked.refetch(), version.refetch()]);
        return list.data && v.data !== undefined ? { ranked: list.data, version: v.data } : null;
      }}
    />
  );
}
