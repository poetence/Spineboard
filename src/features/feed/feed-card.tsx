import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { behind, isolate, LAMP_SPACE, Spotlight } from '@/components/ui/spotlight';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { ReviewText } from '@/features/library/review-text';
import { StarDisplay } from '@/features/library/stars';
import { formatScore } from '@/features/ranking/format';
import { Avatar } from '@/features/social/avatar';
import { displayName } from '@/features/social/names';
import { useTextWidth } from '@/hooks/use-text-width';
import { formatNumber, formatRelativeTime } from '@/i18n/format';
import { space, useColors } from '@/theme';

import type { FeedItem } from './queries';

const COVER_WIDTH = 96;
const FEATURED_WIDTH = 210;

function openProfile(username: string) {
  router.push({ pathname: '/u/[username]', params: { username } });
}

// One feed event. Book events lead with the cover, and the featured one (the newest) is large and
// lit; "followed" is a line between two people.
export function FeedCard({
  item,
  viewerId,
  featured = false,
  hung,
}: {
  item: FeedItem;
  viewerId: string | null;
  featured?: boolean;
  // Hung in the wide window's gallery: this wide, standing on a shelf this high, this brightly lit.
  hung?: { width: number; shelf: number; light: number };
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const textWidth = useTextWidth();
  const actor = displayName(item.actor);
  const when = formatRelativeTime(item.createdAt);

  if (item.type === 'followed' && item.subject) {
    const subject = displayName(item.subject);
    return (
      <View style={[styles.card, styles.followRow, { borderColor: colors.rule }]}>
        <Avatar name={actor} path={item.actor.avatar_path} size={32} />
        <AppText style={styles.flex}>{t('feed.followed', { actor, subject })}</AppText>
        <AppText variant="caption" color="mutedInk">
          {when}
        </AppText>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => openProfile(item.subject!.username)}
          accessibilityRole="link"
          accessibilityLabel={`${t('feed.followed', { actor, subject })}, ${when}`}
        />
      </View>
    );
  }

  const work = item.work;
  if (!work) return null;
  const verb = t(`feed.verbs.${item.type}`, { actor });
  const openBook = () => router.push({ pathname: '/book/[id]', params: { id: work.id } });
  const ownReview = item.actor.id === viewerId;

  const cover = (
    <BookCover
      title={work.title}
      author={work.author}
      cover={olCover(work.cover_id)}
      width={hung ? hung.width : featured ? FEATURED_WIDTH : COVER_WIDTH}
      natural={featured}
    />
  );
  const beside = !featured && !hung;
  const centered = featured && styles.centered;

  return (
    <View
      style={hung ? styles.hung : [styles.card, { borderColor: colors.rule }, featured && isolate]}
    >
      <View
        style={
          featured ? [styles.featured, behind] : hung ? [styles.hungBody, behind] : styles.body
        }
      >
        <Pressable
          onPress={openBook}
          accessibilityRole="link"
          accessibilityLabel={
            work.author
              ? t('books.openBookBy', { title: work.title, author: work.author })
              : t('books.openBook', { title: work.title })
          }
          style={[
            (featured || hung) && behind,
            hung && { height: hung.shelf, justifyContent: 'flex-end', alignItems: 'flex-start' },
          ]}
        >
          {featured ? (
            <Spotlight>{cover}</Spotlight>
          ) : hung ? (
            // Its own box, so the light centers on the cover and the cover lines up with its text.
            <View>
              <Spotlight strength={hung.light}>{cover}</Spotlight>
            </View>
          ) : (
            cover
          )}
        </Pressable>
        <View
          style={[styles.details, beside && textWidth(120), featured && styles.featuredDetails]}
        >
          <Pressable onPress={openBook} accessibilityElementsHidden importantForAccessibility="no">
            <AppText variant={featured ? 'title' : 'heading'} numberOfLines={3} style={centered}>
              {work.title}
            </AppText>
            {work.author ? (
              <AppText color="mutedInk" numberOfLines={2} style={centered}>
                {work.author}
              </AppText>
            ) : null}
          </Pressable>

          <Pressable
            style={styles.header}
            onPress={() => openProfile(item.actor.username)}
            accessibilityRole="link"
            accessibilityLabel={`${verb}, ${when}`}
          >
            <Avatar name={actor} path={item.actor.avatar_path} size={24} />
            <View style={styles.shrink}>
              <AppText variant="label" numberOfLines={3}>
                {verb}
              </AppText>
              <AppText variant="caption" color="mutedInk">
                {when}
              </AppText>
            </View>
          </Pressable>

          {item.ranked ? (
            <View style={styles.ranked}>
              <AppText variant="heading" color={item.ranked.bucket}>
                {item.ranked.score !== null
                  ? t('feed.rankScore', {
                      rank: formatNumber(item.ranked.rank),
                      score: formatScore(item.ranked.score),
                    })
                  : t('feed.rank', { rank: formatNumber(item.ranked.rank) })}
              </AppText>
              <AppText variant="caption" color="mutedInk">
                {t(`ranking.buckets.${item.ranked.bucket}`)}
              </AppText>
            </View>
          ) : null}

          {item.read?.rating ? (
            <StarDisplay rating={item.read.rating} size={featured ? 20 : 16} />
          ) : null}
          {item.read?.is_reread && item.type === 'finished_read' ? (
            <AppText variant="caption" color="mutedInk">
              {t('feed.reread')}
            </AppText>
          ) : null}
        </View>
      </View>

      {item.read?.review && (item.type === 'finished_read' || item.type === 'reviewed') ? (
        <View style={styles.review}>
          <ReviewText review={item.read.review} hasSpoilers={item.read.has_spoilers} />
          {!ownReview ? (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/report',
                  params: { targetType: 'read', targetId: item.read!.id, name: actor },
                })
              }
              accessibilityRole="button"
              accessibilityLabel={t('report.reportReviewBy', { name: actor })}
              hitSlop={space.sm}
              style={styles.reportLink}
            >
              <AppText variant="caption" color="mutedInk">
                {t('report.action')}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    // Side by side on a wide window, both reach the taller one's bottom line.
    flexGrow: 1,
    gap: space.md,
    paddingVertical: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  followRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  body: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, alignItems: 'flex-start' },
  details: { gap: space.sm },
  featured: { alignItems: 'center', gap: space.lg, paddingTop: LAMP_SPACE },
  featuredDetails: { alignItems: 'center' },
  hung: { gap: space.md, paddingTop: LAMP_SPACE },
  hungBody: { gap: space.xl },
  centered: { textAlign: 'center' },
  shrink: { flexShrink: 1 },
  // The rank, then the feeling in words on the same line.
  ranked: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.sm },
  review: { gap: space.xs },
  reportLink: { alignSelf: 'flex-end' },
  flex: { flex: 1 },
});
