// The Ranked tab: books waiting to be ranked, then everything you've ranked, as a wall
// or a list. Both can be long, so they share one virtualized list.
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError } from '@/components/ui/load-error';
import { Screen, screenColumn, wideColumn } from '@/components/ui/screen';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { type RankedBook, useUnrankedReads } from '@/features/ranking/queries';
import { RankedRow, startsBucket } from '@/features/ranking/ranked-list';
import {
  hangBooks,
  useRankedView,
  ViewSwitch,
  WallKey,
  type WallRow,
  WallRowView,
} from '@/features/ranking/ranked-wall';
import { useWide } from '@/hooks/use-wide';
import { formatNumber } from '@/i18n/format';
import { SCORE_VISIBILITY_THRESHOLD } from '@/ranking/constants';
import { space, useColors } from '@/theme';

type Item =
  | { key: string; row: WallRow; alone: boolean }
  | { key: string; book: RankedBook; startsBucket: boolean };

export default function Ranked() {
  const { t } = useTranslation();
  const colors = useColors();
  const wide = useWide();
  const [width, setWidth] = useState(0);
  const { ranked, read, unranked } = useUnrankedReads();
  const [view, setView] = useRankedView();

  if (ranked.isPending || read.isPending) {
    return (
      <Screen centered inTabs>
        <ActivityIndicator color={colors.accent} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }

  // Nothing to show yet and a load failed: say so, never "no books ranked".
  const failed = [ranked, read].find((q) => q.isError && q.data === undefined);
  if (failed) {
    return (
      <Screen centered inTabs>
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
  const toGo = SCORE_VISIBILITY_THRESHOLD - list.length;

  const items: Item[] =
    view === 'wall'
      ? hangBooks(list, width).map((row, i, rows) => ({
          key: `wall-${i}`,
          row,
          alone: rows.length === 1,
        }))
      : list.map((book, i) => ({ key: book.workId, book, startsBucket: startsBucket(list, i) }));

  // The header has the column's width, so it measures the wall.
  const header = (
    <View style={styles.header} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View style={styles.titleRow}>
        <AppText variant={wide ? 'hero' : 'title'} accessibilityRole="header">
          {list.length === 0
            ? t('tabs.ranked')
            : view === 'wall'
              ? t('ranking.yourWall')
              : t('ranking.yourList')}
        </AppText>
        {list.length > 0 ? (
          <View style={styles.switch}>
            <ViewSwitch value={view} onChange={setView} />
          </View>
        ) : null}
      </View>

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
                    cover={olCover(work.cover_id)}
                    width={76}
                  />
                  <AppText variant="caption" color="accent">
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
        <>
          <AppText variant="caption" color="mutedInk">
            {toGo > 0
              ? t('ranking.scoresSoon', { count: toGo, formatted: formatNumber(toGo) })
              : t('ranking.scoresRelative')}
          </AppText>
          {view === 'wall' ? <WallKey books={list} /> : null}
        </>
      )}
    </View>
  );

  return (
    <Screen bare inTabs>
      <FlatList
        data={items}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) =>
          'row' in item ? (
            <View style={styles.wallRow}>
              <WallRowView row={item.row} alone={item.alone} />
            </View>
          ) : (
            <View style={styles.listRow}>
              <RankedRow book={item.book} startsBucket={item.startsBucket} />
            </View>
          )
        }
        ListHeaderComponent={header}
        contentContainerStyle={[screenColumn, wide && wideColumn, styles.content]}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tray: { gap: space.sm },
  trayRow: { flexDirection: 'row', gap: space.md },
  trayItem: { minWidth: 76, alignItems: 'center', gap: space.xs },
  // Rows space themselves: list rows touch, wall rows don't.
  content: { gap: 0 },
  header: { gap: space.lg },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.md,
  },
  switch: { minWidth: 160 },
  // On a wide window a row's title and score stay close enough to read together.
  listRow: { width: '100%', maxWidth: 720 },
  wallRow: { paddingTop: space.lg },
});
