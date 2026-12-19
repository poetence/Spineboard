import type { SearchResult } from '@shared/books/types';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { space, useColors } from '@/theme';

import { BookCover } from './book-cover';

type Props = {
  result: SearchResult;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
};

export function SearchResultRow({ result, onPress, busy = false, disabled = false }: Props) {
  const { t } = useTranslation();
  const colors = useColors();
  const author = result.authors.join(', ');
  const meta = [author, result.year === null ? null : String(result.year)]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={
        author
          ? t('books.openBookBy', { title: result.title, author })
          : t('books.openBook', { title: result.title })
      }
      accessibilityState={{ busy, disabled }}
      style={({ pressed }) => [styles.row, { opacity: pressed ? 0.7 : 1 }]}
    >
      <BookCover title={result.title} author={result.authors[0]} cover={result.cover} width={52} />
      <View style={styles.text}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {result.title}
        </AppText>
        {result.subtitle ? (
          <AppText variant="caption" color="fadedInk" numberOfLines={1}>
            {result.subtitle}
          </AppText>
        ) : null}
        {meta ? (
          <AppText variant="caption" color="fadedInk" numberOfLines={1}>
            {meta}
          </AppText>
        ) : null}
      </View>
      {busy ? <ActivityIndicator color={colors.oxblood} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  text: { flex: 1, gap: space.xxs },
});
