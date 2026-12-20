import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { radius, space, useColors } from '@/theme';

import type { WorkSummary } from './queries';

const COLUMNS = 3;

// Covers in a three-column grid at true aspect ratio. Cover art is the hero.
// `badges` (same order as `works`) puts a small label on a cover's corner, e.g. its rank; give
// `labels` too so screen readers hear what the badge shows.
export function ShelfGrid({
  works,
  badges,
  labels,
}: {
  works: WorkSummary[];
  badges?: (string | null)[];
  labels?: string[];
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const coverWidth = width ? Math.floor((width - space.md * (COLUMNS - 1)) / COLUMNS) : 0;
  return (
    <View style={styles.grid} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {coverWidth > 0
        ? works.map((work, i) => (
            <Pressable
              key={work.id}
              onPress={() => router.push({ pathname: '/book/[id]', params: { id: work.id } })}
              accessibilityRole="button"
              accessibilityLabel={
                labels?.[i] ??
                (work.author
                  ? t('books.openBookBy', { title: work.title, author: work.author })
                  : t('books.openBook', { title: work.title }))
              }
              style={({ pressed }) => [{ width: coverWidth, opacity: pressed ? 0.75 : 1 }]}
            >
              <BookCover
                title={work.title}
                author={work.author}
                cover={olCover(work.default_cover_id)}
                width={coverWidth}
              />
              {badges?.[i] ? (
                <View
                  style={[styles.badge, { backgroundColor: colors.ink }]}
                  importantForAccessibility="no-hide-descendants"
                  accessibilityElementsHidden
                >
                  <AppText variant="caption" style={{ color: colors.paper }}>
                    {badges[i]}
                  </AppText>
                </View>
              ) : null}
            </Pressable>
          ))
        : null}
    </View>
  );
}

// A compact horizontal row: cover, title, author, optional trailing element.
export function WorkLine({
  work,
  children,
  onPress,
}: {
  work: WorkSummary;
  children?: React.ReactNode;
  onPress?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.line}>
      <Pressable
        onPress={
          onPress ?? (() => router.push({ pathname: '/book/[id]', params: { id: work.id } }))
        }
        accessibilityRole="button"
        accessibilityLabel={
          work.author
            ? t('books.openBookBy', { title: work.title, author: work.author })
            : t('books.openBook', { title: work.title })
        }
        style={styles.lineMain}
      >
        <BookCover
          title={work.title}
          author={work.author}
          cover={olCover(work.default_cover_id)}
          width={48}
        />
        <View style={styles.lineText}>
          <AppText variant="bodyStrong" numberOfLines={2}>
            {work.title}
          </AppText>
          {work.author ? (
            <AppText variant="caption" color="fadedInk" numberOfLines={1}>
              {work.author}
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
  badge: {
    position: 'absolute',
    top: space.xs,
    start: space.xs,
    minWidth: 24,
    paddingHorizontal: space.xs,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  lineMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  lineText: { flex: 1, gap: space.xxs },
});
