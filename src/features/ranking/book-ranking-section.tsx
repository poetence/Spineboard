// Where this book sits in your ranking, on the book page: rank it, re-rank it or take it out.
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { useMyShelfEntry } from '@/features/library/queries';
import { formatNumber } from '@/i18n/format';
import { errorMessage } from '@/lib/error-message';
import { space, useColors } from '@/theme';

import type { Bucket } from '@/ranking/constants';
import { formatScore } from './format';
import { useMyRankedBooks, useRankingVersion, useRankRemove } from './queries';

// The least each of the two buttons needs, at the default text size; large text stacks them.
const ACTION_WIDTH = 130;

export function BookRankingSection({ workId }: { workId: string }) {
  const { t } = useTranslation();
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  const shelf = useMyShelfEntry(workId);
  const ranked = useMyRankedBooks();
  const version = useRankingVersion();
  const remove = useRankRemove();
  const [confirming, setConfirming] = useState(false);

  const entry = ranked.data?.find((b) => b.workId === workId) ?? null;
  const isRead = shelf.data?.status === 'read';
  if (!entry && !isRead) return null;

  const action = [styles.action, { flexBasis: ACTION_WIDTH * fontScale }];
  const openRank = () => router.push({ pathname: '/rank', params: { workId } });

  if (!entry) {
    return (
      <View style={styles.section}>
        <Button variant="secondary" label={t('ranking.rankIt')} onPress={openRank} />
      </View>
    );
  }

  return (
    <View style={styles.section}>
      <View style={[styles.facts, { borderColor: colors.rule }]}>
        <Fact
          value={t('ranking.rankNumber', { rank: formatNumber(entry.overallRank) })}
          label={t('ranking.yourRank')}
        />
        {entry.score !== null ? (
          <Fact value={formatScore(entry.score)} label={t('ranking.yourScore')} />
        ) : null}
        <Fact
          value={t(`ranking.buckets.${entry.bucket}`)}
          label={t('ranking.howItWas')}
          color={entry.bucket}
        />
      </View>
      <View style={styles.row}>
        <View style={action}>
          <Button variant="secondary" label={t('ranking.rerank')} onPress={openRank} />
        </View>
        <View style={action}>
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

// Read as one thing: "Your rank: #1".
function Fact({ value, label, color }: { value: string; label: string; color?: Bucket }) {
  return (
    <View accessible role="group" accessibilityLabel={`${label}: ${value}`} style={styles.fact}>
      <AppText variant="heading" color={color}>
        {value}
      </AppText>
      <AppText variant="caption" color="mutedInk">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: space.md,
    paddingVertical: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  fact: { gap: space.xxs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  action: { flexGrow: 1, flexShrink: 1, maxWidth: '100%' },
});
