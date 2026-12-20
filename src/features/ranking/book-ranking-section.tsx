// Where this book sits in your ranking, on the book page: rank it, re-rank it or take it out.
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { useMyShelfEntry } from '@/features/library/queries';
import { formatNumber } from '@/i18n/format';
import { errorMessage } from '@/lib/error-message';
import { radius, space, useColors } from '@/theme';

import { formatScore } from './format';
import { useMyRankedBooks, useRankingVersion, useRankRemove } from './queries';

export function BookRankingSection({ workId }: { workId: string }) {
  const { t } = useTranslation();
  const colors = useColors();
  const shelf = useMyShelfEntry(workId);
  const ranked = useMyRankedBooks();
  const version = useRankingVersion();
  const remove = useRankRemove();
  const [confirming, setConfirming] = useState(false);

  const entry = ranked.data?.find((b) => b.workId === workId) ?? null;
  const isRead = shelf.data?.status === 'read';
  if (!entry && !isRead) return null;

  const openRank = () => router.push({ pathname: '/rank', params: { workId } });

  if (!entry) {
    return (
      <View style={styles.section}>
        <Button variant="secondary" label={t('ranking.rankIt')} onPress={openRank} />
      </View>
    );
  }

  return (
    <View style={[styles.section, styles.card, { borderColor: colors.rule }]}>
      <AppText variant="heading">
        {entry.score === null
          ? t('ranking.resultRank', { rank: formatNumber(entry.overallRank) })
          : t('ranking.resultRankScore', {
              rank: formatNumber(entry.overallRank),
              score: formatScore(entry.score),
            })}
      </AppText>
      <AppText color="fadedInk">{t(`ranking.buckets.${entry.bucket}`)}</AppText>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button variant="secondary" label={t('ranking.rerank')} onPress={openRank} />
        </View>
        <View style={styles.flex}>
          <Button
            variant={confirming ? 'danger' : 'ghost'}
            label={confirming ? t('ranking.removeConfirm') : t('ranking.remove')}
            loading={remove.isPending}
            onPress={() => {
              if (!confirming) {
                setConfirming(true);
                return;
              }
              if (version.data === undefined) return;
              remove.mutate(
                { workId, expectedVersion: version.data },
                { onSettled: () => setConfirming(false) },
              );
            }}
          />
        </View>
      </View>
      <FormMessage message={remove.error ? errorMessage(t, remove.error) : null} />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  card: { borderWidth: 1, borderRadius: radius.md, padding: space.md },
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
});
