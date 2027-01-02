import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { LoadError } from '@/components/ui/load-error';
import { useUserId } from '@/features/auth/auth-provider';
import { StarDisplay } from '@/features/library/stars';
import { useTextWidth } from '@/hooks/use-text-width';
import { formatNumber } from '@/i18n/format';
import { radius, space, useColors } from '@/theme';

import { useProfileStats } from './queries';
import { ScoreHistogram } from './score-histogram';

const TILE_WIDTH = 100;

// This year's reading, the all-time average rating, top authors and the score distribution.
// Only for profiles the viewer can see; RLS makes the numbers empty otherwise.
export function ProfileStats({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const textWidth = useTextWidth();
  const viewer = useUserId();
  const stats = useProfileStats(userId);
  const s = stats.data;
  if (stats.isError && !s) {
    return <LoadError error={stats.error} onRetry={() => void stats.refetch()} />;
  }
  if (!s || (s.books_read === 0 && s.ranked_count === 0)) return null;

  return (
    <View style={styles.container}>
      <AppText variant="heading" accessibilityRole="header">
        {t('social.stats.title')}
      </AppText>
      <View style={styles.tiles}>
        {s.books_this_year > 0 ? (
          <>
            <Tile
              value={formatNumber(s.books_this_year)}
              label={t('social.stats.booksThisYear', {
                count: s.books_this_year,
                year: String(s.year),
              })}
            />
            <Tile
              value={formatNumber(s.pages_this_year)}
              label={t('social.stats.pagesThisYear', { year: String(s.year) })}
            />
          </>
        ) : null}
        {s.average_rating !== null ? (
          <Tile
            value={formatNumber(s.average_rating, { maximumFractionDigits: 1 })}
            label={t('social.stats.averageRating', {
              count: s.ratings_count,
              formatted: formatNumber(s.ratings_count),
            })}
          >
            <StarDisplay rating={Math.round(s.average_rating * 2) / 2} size={14} />
          </Tile>
        ) : null}
      </View>

      {s.top_authors.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="label" color="mutedInk">
            {t('social.stats.topAuthors')}
          </AppText>
          {s.top_authors.map((author) => (
            <Pressable
              key={author.id}
              // Author pages need an account.
              disabled={!viewer}
              onPress={() => router.push({ pathname: '/author/[id]', params: { id: author.id } })}
              accessibilityRole={viewer ? 'link' : 'text'}
              style={styles.authorRow}
            >
              <AppText variant="bodyStrong" style={textWidth(120)} numberOfLines={2}>
                {author.name}
              </AppText>
              <AppText color="mutedInk">
                {t('social.stats.authorBooks', {
                  count: author.books,
                  formatted: formatNumber(author.books),
                })}
              </AppText>
            </Pressable>
          ))}
        </View>
      ) : null}

      {s.score_distribution ? (
        <View style={styles.section}>
          <AppText variant="label" color="mutedInk">
            {t('social.stats.scores')}
          </AppText>
          <ScoreHistogram bins={s.score_distribution} />
        </View>
      ) : s.ranked_count > 0 ? (
        <AppText color="mutedInk">
          {t('social.stats.bucketCounts', {
            loved: formatNumber(s.bucket_counts.loved),
            fine: formatNumber(s.bucket_counts.fine),
            disliked: formatNumber(s.bucket_counts.disliked),
          })}
        </AppText>
      ) : null}
    </View>
  );
}

function Tile({ value, label, children }: { value: string; label: string; children?: ReactNode }) {
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  return (
    <View
      style={[
        styles.tile,
        // Larger text gets wider tiles, so they wrap onto more rows instead of splitting words.
        { backgroundColor: colors.surface, flexBasis: TILE_WIDTH * fontScale },
      ]}
    >
      <AppText variant="title">{value}</AppText>
      {children}
      <AppText variant="caption" color="mutedInk">
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.md },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: {
    flexGrow: 1,
    maxWidth: '100%',
    padding: space.md,
    borderRadius: radius.md,
    gap: space.xxs,
  },
  section: { gap: space.sm },
  authorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: space.md,
    paddingVertical: space.xs,
  },
});
