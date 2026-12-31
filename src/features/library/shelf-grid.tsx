import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { useOpenBook } from '@/features/books/open-book';
import { space } from '@/theme';

import type { WorkSummary } from './queries';

const COLUMNS = 3;

// Covers in a three-column grid at true aspect ratio. Cover art is the hero.
export function ShelfGrid({ works }: { works: WorkSummary[] }) {
  const { t } = useTranslation();
  const openBook = useOpenBook();
  const [width, setWidth] = useState(0);
  const coverWidth = width ? Math.floor((width - space.md * (COLUMNS - 1)) / COLUMNS) : 0;
  return (
    <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {coverWidth > 0
        ? works.map((work) => (
            <Pressable
              key={work.id}
              onPress={() => openBook(work.id)}
              accessibilityRole="button"
              accessibilityLabel={
                work.author
                  ? t('books.openBookBy', { title: work.title, author: work.author })
                  : t('books.openBook', { title: work.title })
              }
              style={({ pressed }) => [{ width: coverWidth, opacity: pressed ? 0.75 : 1 }]}
            >
              <BookCover
                title={work.title}
                author={work.author}
                cover={olCover(work.cover_id)}
                width={coverWidth}
              />
            </Pressable>
          ))
        : null}
    </View>
  );
}

// A compact horizontal row: cover, title, author, optional trailing element.
export function WorkLine({
  work,
  note,
  children,
  onPress,
}: {
  work: WorkSummary;
  // A line under the author.
  note?: string | null;
  children?: React.ReactNode;
  onPress?: () => void;
}) {
  const { t } = useTranslation();
  const openBook = useOpenBook();
  return (
    <View style={styles.line}>
      <Pressable
        onPress={onPress ?? (() => openBook(work.id))}
        accessibilityRole="button"
        accessibilityLabel={[
          work.author
            ? t('books.openBookBy', { title: work.title, author: work.author })
            : t('books.openBook', { title: work.title }),
          note,
        ]
          .filter(Boolean)
          .join(', ')}
        style={styles.lineMain}
      >
        <BookCover
          title={work.title}
          author={work.author}
          cover={olCover(work.cover_id)}
          width={60}
        />
        <View style={styles.lineText}>
          <AppText variant="bodyStrong" numberOfLines={2}>
            {work.title}
          </AppText>
          {work.author ? (
            <AppText variant="caption" color="mutedInk" numberOfLines={1}>
              {work.author}
            </AppText>
          ) : null}
          {note ? (
            <AppText variant="caption" color="mutedInk">
              {note}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  lineMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  lineText: { flex: 1, gap: space.xxs },
});
