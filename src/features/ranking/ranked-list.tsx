import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { formatNumber } from '@/i18n/format';
import { space, useColors } from '@/theme';

import type { RankedBook } from './queries';
import { formatScore } from './format';

// The ranked list, grouped under bucket headings, best first.
export function RankedList({ books }: { books: RankedBook[] }) {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <View>
      {books.map((book, i) => {
        const newBucket = i === 0 || books[i - 1]?.bucket !== book.bucket;
        const label =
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
        return (
          <View key={book.workId}>
            {newBucket ? (
              <AppText
                variant="label"
                color="fadedInk"
                accessibilityRole="header"
                style={styles.heading}
              >
                {t(`ranking.buckets.${book.bucket}`)}
              </AppText>
            ) : null}
            <Pressable
              onPress={() => router.push({ pathname: '/book/[id]', params: { id: book.workId } })}
              accessibilityRole="button"
              accessibilityLabel={label}
              style={({ pressed }) => [
                styles.row,
                { borderColor: colors.rule, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <AppText variant="heading" style={styles.rank}>
                {formatNumber(book.overallRank)}
              </AppText>
              <BookCover
                title={book.work.title}
                author={book.work.author}
                cover={olCover(book.work.default_cover_id)}
                width={44}
              />
              <View style={styles.text}>
                <AppText variant="bodyStrong" numberOfLines={2}>
                  {book.work.title}
                </AppText>
                {book.work.author ? (
                  <AppText variant="caption" color="fadedInk" numberOfLines={1}>
                    {book.work.author}
                  </AppText>
                ) : null}
              </View>
              {book.score !== null ? (
                <AppText variant="heading" color="oxblood">
                  {formatScore(book.score)}
                </AppText>
              ) : null}
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { paddingTop: space.md, paddingBottom: space.xs },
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
