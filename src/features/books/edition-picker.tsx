// A list of a work's editions; picking one shows its cover and details. M3's log sheet reuses
// it to record which edition someone read.
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { useTextWidth } from '@/hooks/use-text-width';
import { formatLanguage, formatNumber } from '@/i18n/format';
import { radius, space, useColors } from '@/theme';

import { BookCover } from './book-cover';
import { olCover } from './covers';
import { type Edition, editionYear } from './editions';

export function editionSummary(t: ReturnType<typeof useTranslation>['t'], edition: Edition) {
  const year = editionYear(edition);
  return {
    heading: [edition.format ? t(`books.format.${edition.format}`) : null, year]
      .filter((v) => v !== null)
      .join(' · '),
    publisher: edition.publisher,
    details: [
      edition.page_count
        ? t('books.pages', {
            count: edition.page_count,
            formatted: formatNumber(edition.page_count),
          })
        : null,
      edition.language ? formatLanguage(edition.language) : null,
      edition.isbn_13 ? t('books.isbn', { isbn: edition.isbn_13 }) : null,
    ]
      .filter(Boolean)
      .join(' · '),
  };
}

type Props = {
  editions: Edition[];
  workTitle: string;
  workCoverId: string | null;
  selectedId: string | null;
  onSelect: (edition: Edition) => void;
};

export function EditionPicker({ editions, workTitle, workCoverId, selectedId, onSelect }: Props) {
  const { t } = useTranslation();
  const colors = useColors();
  const textWidth = useTextWidth();
  return (
    <View style={styles.list} accessibilityRole="list">
      {editions.map((edition) => {
        const summary = editionSummary(t, edition);
        const selected = edition.id === selectedId;
        const title = edition.title ?? workTitle;
        return (
          <Pressable
            key={edition.id}
            onPress={() => onSelect(edition)}
            accessibilityRole="radio"
            accessibilityState={{ selected, checked: selected }}
            accessibilityLabel={[summary.heading || title, summary.publisher, summary.details]
              .filter(Boolean)
              .join(', ')}
            style={({ pressed }) => [
              styles.row,
              {
                backgroundColor: selected ? colors.surface : 'transparent',
                borderColor: selected ? colors.accent : colors.outline,
                opacity: pressed ? 0.7 : 1,
              },
            ]}
          >
            <BookCover title={title} cover={olCover(edition.cover_id ?? workCoverId)} width={40} />
            <View style={[styles.text, textWidth(170)]}>
              <AppText variant="bodyStrong">{summary.heading || t('books.unknownEdition')}</AppText>
              {summary.publisher ? (
                <AppText variant="caption" color="mutedInk" numberOfLines={3}>
                  {summary.publisher}
                </AppText>
              ) : null}
              {summary.details ? (
                <AppText variant="caption" color="mutedInk">
                  {summary.details}
                </AppText>
              ) : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.md,
    padding: space.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  text: { gap: space.xxs },
});
