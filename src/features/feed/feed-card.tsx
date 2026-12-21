import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { ReviewText } from '@/features/library/review-text';
import { StarDisplay } from '@/features/library/stars';
import { formatScore } from '@/features/ranking/format';
import { Avatar } from '@/features/social/avatar';
import { displayName } from '@/features/social/names';
import { formatNumber, formatRelativeTime } from '@/i18n/format';
import { radius, space, useColors } from '@/theme';

import type { FeedItem } from './queries';

const COVER_WIDTH = 96;

function openProfile(username: string) {
  router.push({ pathname: '/u/[username]', params: { username } });
}

// One feed event. Book events lead with the cover; "followed" is a line between two people.
export function FeedCard({ item, viewerId }: { item: FeedItem; viewerId: string | null }) {
  const { t } = useTranslation();
  const colors = useColors();
  const actor = displayName(item.actor);
  const when = formatRelativeTime(item.createdAt);

  if (item.type === 'followed' && item.subject) {
    const subject = displayName(item.subject);
    return (
      <View style={[styles.card, styles.followRow, { borderColor: colors.rule }]}>
        <Avatar name={actor} path={item.actor.avatar_path} size={32} />
        <AppText style={styles.flex}>{t('feed.followed', { actor, subject })}</AppText>
        <AppText variant="caption" color="fadedInk">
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

  return (
    <View style={[styles.card, { borderColor: colors.rule }]}>
      <Pressable
        style={styles.header}
        onPress={() => openProfile(item.actor.username)}
        accessibilityRole="link"
        accessibilityLabel={`${verb}, ${when}`}
      >
        <Avatar name={actor} path={item.actor.avatar_path} size={28} />
        <AppText variant="label" style={styles.flex} numberOfLines={2}>
          {verb}
        </AppText>
        <AppText variant="caption" color="fadedInk">
          {when}
        </AppText>
      </Pressable>

      <View style={styles.body}>
        <Pressable
          onPress={openBook}
          accessibilityRole="link"
          accessibilityLabel={
            work.author
              ? t('books.openBookBy', { title: work.title, author: work.author })
              : t('books.openBook', { title: work.title })
          }
        >
          <BookCover
            title={work.title}
            author={work.author}
            cover={olCover(work.default_cover_id)}
            width={COVER_WIDTH}
          />
        </Pressable>
        <View style={styles.details}>
          <Pressable onPress={openBook} accessibilityElementsHidden importantForAccessibility="no">
            <AppText variant="heading" numberOfLines={3}>
              {work.title}
            </AppText>
            {work.author ? (
              <AppText color="fadedInk" numberOfLines={1}>
                {work.author}
              </AppText>
            ) : null}
          </Pressable>

          {item.ranked ? (
            <View style={[styles.chip, { backgroundColor: colors.ink }]}>
              <AppText variant="label" style={{ color: colors.paper }}>
                {item.ranked.score !== null
                  ? t('feed.rankScore', {
                      rank: formatNumber(item.ranked.rank),
                      score: formatScore(item.ranked.score),
                    })
                  : t('feed.rank', { rank: formatNumber(item.ranked.rank) })}
              </AppText>
            </View>
          ) : null}
          {item.ranked ? (
            <AppText variant="caption" color="fadedInk">
              {t(`ranking.buckets.${item.ranked.bucket}`)}
            </AppText>
          ) : null}

          {item.read?.rating ? <StarDisplay rating={item.read.rating} size={16} /> : null}
          {item.read?.is_reread && item.type === 'finished_read' ? (
            <AppText variant="caption" color="fadedInk">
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
              <AppText variant="caption" color="fadedInk">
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
    gap: space.md,
    paddingVertical: space.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  followRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  body: { flexDirection: 'row', gap: space.lg, alignItems: 'flex-start' },
  details: { flex: 1, gap: space.sm },
  chip: {
    alignSelf: 'flex-start',
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
  },
  review: { gap: space.xs },
  reportLink: { alignSelf: 'flex-end' },
  flex: { flex: 1 },
});
