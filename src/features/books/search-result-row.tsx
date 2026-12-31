import type { SearchResult } from '@shared/books/types';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { behind, Spotlight } from '@/components/ui/spotlight';
import { formatNumber } from '@/i18n/format';
import { space, useColors } from '@/theme';

import { BookCover } from './book-cover';

type Props = {
  result: SearchResult;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  // The best match: large and lit.
  featured?: boolean;
  // Where it stands on your list, if you've ranked it.
  rank?: number;
};

export function SearchResultRow({
  result,
  onPress,
  busy = false,
  disabled = false,
  featured = false,
  rank,
}: Props) {
  const { t } = useTranslation();
  const colors = useColors();
  const author = result.authors.join(', ');
  const meta = [author, result.year === null ? null : String(result.year)]
    .filter(Boolean)
    .join(' · ');

  const yourRank = rank === undefined ? null : t('search.yourRank', { rank: formatNumber(rank) });
  const cover = (
    <BookCover
      title={result.title}
      author={result.authors[0]}
      cover={result.cover}
      width={featured ? 150 : 74}
      natural={featured}
    />
  );

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={[
        author
          ? t('books.openBookBy', { title: result.title, author })
          : t('books.openBook', { title: result.title }),
        yourRank,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityState={{ busy, disabled }}
      style={({ pressed }) => [
        styles.row,
        featured ? [styles.featured, behind] : { borderColor: colors.rule },
        { opacity: pressed ? 0.7 : 1 },
      ]}
    >
      {featured ? <Spotlight lamp={false}>{cover}</Spotlight> : cover}
      <View style={styles.text}>
        <AppText variant="heading" numberOfLines={featured ? 4 : 2}>
          {result.title}
        </AppText>
        {result.subtitle ? (
          <AppText variant="caption" color="mutedInk" numberOfLines={1}>
            {result.subtitle}
          </AppText>
        ) : null}
        {meta ? (
          <AppText variant="caption" color="mutedInk" numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}
        {yourRank ? (
          <AppText variant="label" color="accent">
            {yourRank}
          </AppText>
        ) : null}
      </View>
      {busy ? <ActivityIndicator color={colors.accent} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    paddingVertical: space.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  featured: { gap: space.xl, paddingVertical: space.xl, borderTopWidth: 0 },
  text: { flex: 1, gap: space.xxs },
});
