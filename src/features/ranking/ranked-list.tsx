import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { useOpenBook } from '@/features/books/open-book';
import { formatNumber } from '@/i18n/format';
import { space, useColors } from '@/theme';

import type { RankedBook } from './queries';
import { formatScore } from './format';

// "Number 3: Circe, scored 8.8", for screen readers.
export function useRankedBookLabel() {
  const { t } = useTranslation();
  return (book: RankedBook) =>
    book.score === null
      ? t('ranking.rankedBookLabel', {
          rank: formatNumber(book.overallRank),
          title: book.work.title,
        })
      : t('ranking.rankedBookScoreLabel', {
          rank: formatNumber(book.overallRank),
          title: book.work.title,
          score: formatScore(book.score),
        });
}

// The ranked list, grouped under bucket headings, best first.
export function RankedList({ books }: { books: RankedBook[] }) {
  return (
    <View>
      {books.map((book, i) => (
        <RankedRow key={book.workId} book={book} startsBucket={startsBucket(books, i)} />
      ))}
    </View>
  );
}

export function startsBucket(books: readonly RankedBook[], i: number) {
  return i === 0 || books[i - 1]?.bucket !== books[i]?.bucket;
}

// One book, under its bucket's heading if it's the first there.
export function RankedRow({ book, startsBucket }: { book: RankedBook; startsBucket: boolean }) {
  const { t } = useTranslation();
  const colors = useColors();
  const label = useRankedBookLabel();
  const openBook = useOpenBook();
  return (
    <View>
      {startsBucket ? (
        <AppText
          variant="heading"
          color={book.bucket}
          accessibilityRole="header"
          style={styles.heading}
        >
          {t(`ranking.buckets.${book.bucket}`)}
        </AppText>
      ) : null}
      <Pressable
        onPress={() => openBook(book.workId)}
        accessibilityRole="button"
        accessibilityLabel={label(book)}
        style={({ pressed }) => [
          styles.row,
          {
            borderColor: startsBucket ? 'transparent' : colors.rule,
            opacity: pressed ? 0.75 : 1,
          },
        ]}
      >
        <AppText variant="heading" style={styles.rank}>
          {formatNumber(book.overallRank)}
        </AppText>
        <BookCover
          title={book.work.title}
          author={book.work.author}
          cover={olCover(book.work.cover_id)}
          width={44}
        />
        <View style={styles.text}>
          <AppText variant="bodyStrong" numberOfLines={2}>
            {book.work.title}
          </AppText>
          {book.work.author ? (
            <AppText variant="caption" color="mutedInk" numberOfLines={1}>
              {book.work.author}
            </AppText>
          ) : null}
        </View>
        {book.score !== null ? (
          <AppText variant="heading" color={book.bucket}>
            {formatScore(book.score)}
          </AppText>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { paddingTop: space.lg, paddingBottom: space.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  rank: { minWidth: 32, textAlign: 'center' },
  text: { flex: 1, gap: space.xxs },
});
