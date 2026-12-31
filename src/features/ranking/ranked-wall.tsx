// The wall (docs/REDESIGN.md): ranked books hang together, a bigger cover is a higher rank, and
// the frame's color says how you felt.
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { formatNumber } from '@/i18n/format';
import { BUCKETS } from '@/ranking/constants';
import { WALL_GAP, wallRows } from '@/ranking/wall';
import { fontFamily, space, useColors } from '@/theme';

import { formatScore } from './format';
import type { RankedBook } from './queries';
import { useRankedBookLabel } from './ranked-list';

const FRAME = 2;
const MAT = 4;

export type WallRow = { book: RankedBook; width: number }[];

export function hangBooks(books: readonly RankedBook[], width: number): WallRow[] {
  let next = 0;
  return wallRows(books.length, width).map((row) =>
    row.map((w) => ({ book: books[next++]!, width: w })),
  );
}

export function WallRowView({ row, alone }: { row: WallRow; alone: boolean }) {
  return (
    <View style={[styles.row, alone && styles.alone]}>
      {row.map(({ book, width }) => (
        <WallBook key={book.workId} book={book} width={width} />
      ))}
    </View>
  );
}

function WallBook({ book, width }: { book: RankedBook; width: number }) {
  const { t } = useTranslation();
  const label = useRankedBookLabel();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/book/[id]', params: { id: book.workId } })}
      accessibilityRole="button"
      accessibilityLabel={t('ranking.framedBookLabel', {
        book: label(book),
        feeling: t(`ranking.buckets.${book.bucket}`),
      })}
      style={({ pressed }) => ({ width, opacity: pressed ? 0.75 : 1 })}
    >
      <FramedBook book={book} width={width} />
    </Pressable>
  );
}

// A cover in its frame, with its rank and score underneath.
export function FramedBook({ book, width }: { book: RankedBook; width: number }) {
  const colors = useColors();
  return (
    <View style={{ width }}>
      <View style={[styles.frame, { borderColor: colors[book.bucket] }]}>
        <BookCover
          title={book.work.title}
          author={book.work.author}
          cover={olCover(book.work.cover_id)}
          width={width - 2 * (FRAME + MAT)}
          flat
        />
      </View>
      <View style={styles.caption}>
        <AppText variant="caption" style={styles.number}>
          {formatNumber(book.overallRank)}
        </AppText>
        {book.score !== null ? (
          <AppText variant="caption" color={book.bucket} style={styles.number}>
            {formatScore(book.score)}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

// What the frame colors mean, for the feelings on this wall.
export function WallKey({ books }: { books: readonly RankedBook[] }) {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <View style={styles.key}>
      {BUCKETS.filter((bucket) => books.some((b) => b.bucket === bucket)).map((bucket) => (
        <View key={bucket} style={styles.keyItem}>
          <View style={[styles.swatch, { borderColor: colors[bucket] }]} />
          <AppText variant="caption">{t(`ranking.buckets.${bucket}`)}</AppText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: WALL_GAP, alignItems: 'flex-start' },
  // A first row that isn't full yet hangs in the middle of the wall.
  alone: { justifyContent: 'center' },
  frame: { borderWidth: FRAME, padding: MAT },
  caption: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: space.xs,
  },
  number: { fontFamily: fontFamily.bodySemiBold },
  key: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.lg, rowGap: space.xs },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  swatch: { width: 12, height: 16, borderWidth: 2 },
});
