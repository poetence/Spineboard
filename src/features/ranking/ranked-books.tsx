// Someone's ranked books inside a page that scrolls (their profile): the wall or the list, a page
// at a time, so a long ranking doesn't load every cover at once.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { space } from '@/theme';

import type { RankedBook } from './queries';
import { RankedList } from './ranked-list';
import { hangBooks, useRankedView, ViewSwitch, WallKey, WallRowView } from './ranked-wall';

const PAGE = 50;

export function RankedBooks({ books }: { books: RankedBook[] }) {
  const { t } = useTranslation();
  const [view, setView] = useRankedView();
  const [width, setWidth] = useState(0);
  const [limit, setLimit] = useState(PAGE);
  // Laid out in full, then cut at a row, so rows don't reflow when more are shown.
  const rows = hangBooks(books, width);
  const shownRows = rows.filter((row) => row[0]!.book.overallRank <= limit);
  // The last row shown can run past the limit, so on the wall count rows, not books.
  const more = view === 'wall' ? shownRows.length < rows.length : books.length > limit;
  return (
    <View style={styles.container} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ViewSwitch value={view} onChange={setView} />
      {view === 'wall' ? (
        <>
          <WallKey books={books} />
          {shownRows.map((row) => (
            <WallRowView key={row[0]!.book.workId} row={row} alone={rows.length === 1} />
          ))}
        </>
      ) : (
        <RankedList books={books.slice(0, limit)} />
      )}
      {more ? (
        <Button
          variant="secondary"
          label={t('ranking.showMore')}
          onPress={() => setLimit((n) => n + PAGE)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ container: { gap: space.lg } });
