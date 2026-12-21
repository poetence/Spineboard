// The Ranked tab: books waiting to be ranked, then your ranked list (list or grid).
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError } from '@/components/ui/load-error';
import { Screen } from '@/components/ui/screen';
import { Segmented } from '@/components/ui/segmented';
import { useUserId } from '@/features/auth/auth-provider';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { useShelf } from '@/features/library/queries';
import { ShelfGrid } from '@/features/library/shelf-grid';
import { useRankedBooks } from '@/features/ranking/queries';
import { RankedList } from '@/features/ranking/ranked-list';
import { formatNumber } from '@/i18n/format';
import { SCORE_VISIBILITY_THRESHOLD } from '@/ranking/constants';
import { space, useColors } from '@/theme';

export default function Ranked() {
  const { t } = useTranslation();
  const colors = useColors();
  const userId = useUserId();
  const ranked = useRankedBooks(userId);
  const read = useShelf(userId, 'read');
  const [view, setView] = useState<'list' | 'grid'>('list');

  if (ranked.isPending || read.isPending) {
    return (
      <Screen centered>
        <ActivityIndicator color={colors.oxblood} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }

  // Nothing to show yet and a load failed: say so, never "no books ranked".
  const failed = [ranked, read].find((q) => q.isError && q.data === undefined);
  if (failed) {
    return (
      <Screen centered>
        <LoadError
          error={failed.error}
          onRetry={() => {
            void ranked.refetch();
            void read.refetch();
          }}
        />
      </Screen>
    );
  }

  const list = ranked.data ?? [];
  const rankedIds = new Set(list.map((b) => b.workId));
  const unranked = (read.data ?? []).map((item) => item.work).filter((w) => !rankedIds.has(w.id));
  const toGo = SCORE_VISIBILITY_THRESHOLD - list.length;

  return (
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        {t('tabs.ranked')}
      </AppText>

      {unranked.length > 0 ? (
        <View style={styles.tray}>
          <AppText variant="heading" accessibilityRole="header">
            {t('ranking.toRank', {
              count: unranked.length,
              formatted: formatNumber(unranked.length),
            })}
          </AppText>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.trayRow}>
              {unranked.map((work) => (
                <Pressable
                  key={work.id}
                  onPress={() => router.push({ pathname: '/rank', params: { workId: work.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={t('ranking.rankBook', { title: work.title })}
                  style={({ pressed }) => [styles.trayItem, { opacity: pressed ? 0.75 : 1 }]}
                >
                  <BookCover
                    title={work.title}
                    author={work.author}
                    cover={olCover(work.default_cover_id)}
                    width={76}
                  />
                  <AppText variant="caption" color="oxblood">
                    {t('ranking.rank')}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </ScrollView>
        </View>
      ) : null}

      {list.length === 0 ? (
        <EmptyState
          title={t('ranked.emptyTitle')}
          body={t('ranked.emptyBody', { count: SCORE_VISIBILITY_THRESHOLD })}
        />
      ) : (
        <View style={styles.section}>
          <AppText variant="caption" color="fadedInk">
            {toGo > 0
              ? t('ranking.scoresSoon', { count: toGo, formatted: formatNumber(toGo) })
              : t('ranking.scoresRelative')}
          </AppText>
          <Segmented
            options={[
              { value: 'list', label: t('ranking.viewList') },
              { value: 'grid', label: t('ranking.viewGrid') },
            ]}
            value={view}
            onChange={setView}
          />
          {view === 'list' ? (
            <RankedList books={list} />
          ) : (
            <ShelfGrid
              works={list.map((b) => b.work)}
              badges={list.map((b) => formatNumber(b.overallRank))}
              labels={list.map((b) =>
                t('ranking.rankedBookLabel', {
                  rank: formatNumber(b.overallRank),
                  title: b.work.title,
                }),
              )}
            />
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tray: { gap: space.sm },
  trayRow: { flexDirection: 'row', gap: space.md },
  trayItem: { width: 76, alignItems: 'center', gap: space.xs },
  section: { gap: space.md },
});
