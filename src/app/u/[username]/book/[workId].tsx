import { router, useLocalSearchParams } from 'expo-router';
import type { GenerateMetadataFunction } from 'expo-router/server';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError } from '@/components/ui/load-error';
import { Screen } from '@/components/ui/screen';
import { behind, LAMP_SPACE, Spotlight } from '@/components/ui/spotlight';
import { useUserId } from '@/features/auth/auth-provider';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { useWork } from '@/features/books/queries';
import { useOwnerCover, useReadsForWork } from '@/features/library/queries';
import { readDateLine } from '@/features/library/read-row';
import { ReviewText } from '@/features/library/review-text';
import { StarDisplay } from '@/features/library/stars';
import { formatScore } from '@/features/ranking/format';
import { useRankedBooks } from '@/features/ranking/queries';
import { fetchPersonBook, personBookMetadata, requestUrl } from '@/features/share/metadata';
import { Avatar } from '@/features/social/avatar';
import { displayName } from '@/features/social/names';
import { useProfileByUsername } from '@/features/social/queries';
import { formatNumber } from '@/i18n/format';
import { radius, space, useColors } from '@/theme';

// One person's take on one book: where it sits in their ranking, their rating and review.
// This is the page a shared ranking links to.
// Link previews (web server output only): cover, title, rank and score.
export const generateMetadata: GenerateMetadataFunction = async (request, params) => {
  const { person, book, take } = await fetchPersonBook(
    String(params.username ?? ''),
    String(params.workId ?? ''),
  );
  return personBookMetadata(person, book, take, requestUrl(request));
};

export default function PersonBookScreen() {
  const { t } = useTranslation();
  const colors = useColors();
  const { username, workId } = useLocalSearchParams<{ username: string; workId: string }>();
  const viewer = useUserId();
  const profile = useProfileByUsername(username ?? '');
  const work = useWork(workId ?? '');
  const userId = profile.data?.id ?? null;
  const ranked = useRankedBooks(userId);
  const reads = useReadsForWork(userId, workId ?? '');
  // Their copy's cover (optional: the book's default meanwhile, or if it fails).
  const cover = useOwnerCover(userId, workId ?? '');

  // A failed load with nothing cached says so and offers a retry, never "not found" or "nothing
  // yet". (The ranked list and reads only load once the person is known.)
  const failed = [profile, work, ranked, reads].find((q) => q.isError && q.data === undefined);
  if (failed) {
    return (
      <Screen centered underHeader>
        <LoadError
          error={failed.error}
          onRetry={() => {
            for (const q of [profile, work, ranked, reads]) if (q.isError) void q.refetch();
          }}
        />
      </Screen>
    );
  }
  if (profile.isPending || work.isPending || (userId && (ranked.isPending || reads.isPending))) {
    return (
      <Screen centered underHeader>
        <ActivityIndicator color={colors.accent} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }
  if (!profile.data) {
    return (
      <Screen centered underHeader>
        <EmptyState title={t('social.notFoundTitle')} body={t('social.notFoundBody')} />
      </Screen>
    );
  }
  if (!work.data) {
    return (
      <Screen centered underHeader>
        <EmptyState title={t('books.notFoundTitle')} body={t('books.notFoundBody')} />
      </Screen>
    );
  }

  const person = profile.data;
  const name = displayName(person);
  const book = work.data;
  const author = book.authors[0]?.name ?? null;
  const entry = ranked.data?.find((b) => b.workId === book.id) ?? null;
  const read = reads.data?.find((r) => r.status === 'finished') ?? null;
  const openProfile = () =>
    router.push({ pathname: '/u/[username]', params: { username: person.username } });

  return (
    <Screen underHeader>
      <Pressable
        style={styles.person}
        onPress={openProfile}
        accessibilityRole="link"
        accessibilityLabel={t('social.openProfile', { name, username: person.username })}
      >
        <Avatar name={name} path={person.avatar_path} size={32} />
        <AppText variant="label">{t('share.takeOn', { name })}</AppText>
      </Pressable>

      <View style={[styles.hero, behind]}>
        <Spotlight>
          <BookCover
            title={book.title}
            author={author}
            cover={olCover(cover.data ?? book.default_cover_id)}
            width={180}
            natural
          />
        </Spotlight>
        <AppText
          variant="title"
          style={[styles.center, styles.bookTitle]}
          accessibilityRole="header"
        >
          {book.title}
        </AppText>
        {author ? <AppText color="mutedInk">{author}</AppText> : null}
        {entry ? (
          <View style={styles.center}>
            <View style={[styles.chip, { backgroundColor: colors.ink }]}>
              <AppText variant="heading" style={{ color: colors.wall }}>
                {entry.score !== null
                  ? t('feed.rankScore', {
                      rank: formatNumber(entry.overallRank),
                      score: formatScore(entry.score),
                    })
                  : t('feed.rank', { rank: formatNumber(entry.overallRank) })}
              </AppText>
            </View>
            <AppText variant="caption" color="mutedInk" style={styles.center}>
              {t('share.rankedOf', {
                bucket: t(`ranking.buckets.${entry.bucket}`),
                total: formatNumber(ranked.data?.length ?? 0),
              })}
            </AppText>
          </View>
        ) : null}
      </View>

      {read ? (
        <View style={styles.read}>
          <AppText variant="caption" color="mutedInk">
            {readDateLine(t, read)}
          </AppText>
          <StarDisplay rating={read.rating === null ? null : Number(read.rating)} />
          {read.review ? <ReviewText review={read.review} hasSpoilers={read.has_spoilers} /> : null}
        </View>
      ) : !entry ? (
        <AppText color="mutedInk" style={styles.center}>
          {person.is_private ? t('social.privateBody', { name }) : t('share.nothingYet', { name })}
        </AppText>
      ) : null}

      {viewer ? (
        <Button
          variant="secondary"
          label={t('share.openBook')}
          onPress={() => router.push({ pathname: '/book/[id]', params: { id: book.id } })}
        />
      ) : (
        <View style={styles.join}>
          <AppText style={styles.center}>{t('share.joinPitch')}</AppText>
          <Button label={t('share.join')} onPress={() => router.push('/sign-up')} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  person: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  hero: { alignItems: 'center', gap: space.sm, paddingTop: LAMP_SPACE },
  bookTitle: { marginTop: space.md },
  center: { textAlign: 'center', alignItems: 'center', gap: space.xs },
  chip: {
    paddingHorizontal: space.lg,
    paddingVertical: space.xs,
    borderRadius: radius.md,
  },
  read: { gap: space.sm },
  join: { gap: space.md },
});
