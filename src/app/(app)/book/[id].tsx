import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ExpandableText } from '@/components/ui/expandable-text';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { behind, LAMP_SPACE, Spotlight } from '@/components/ui/spotlight';
import { useUserId } from '@/features/auth/auth-provider';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { EditionPicker, editionSummary } from '@/features/books/edition-picker';
import type { Edition } from '@/features/books/editions';
import { type Work, useEditions, useWork } from '@/features/books/queries';
import { BookLibrarySection, BookReviewsSection } from '@/features/library/book-library-section';
import { useMyShelfEntry, useOwnerCover, useSetCover } from '@/features/library/queries';
import { BookRankingSection } from '@/features/ranking/book-ranking-section';
import { useMyRankedBooks } from '@/features/ranking/queries';
import { useWide } from '@/hooks/use-wide';
import { formatNumber } from '@/i18n/format';
import { errorMessage } from '@/lib/error-message';
import { space, useColors } from '@/theme';

export default function BookDetail() {
  const { t } = useTranslation();
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const work = useWork(id);

  if (work.isPending) {
    return (
      <Screen underHeader centered>
        <ActivityIndicator color={colors.accent} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }
  if (work.isError && work.data === undefined) {
    return (
      <Screen underHeader centered>
        <EmptyState
          title={t('books.loadFailed')}
          body={errorMessage(t, work.error)}
          action={<Button label={t('common.tryAgain')} onPress={() => void work.refetch()} />}
        />
      </Screen>
    );
  }
  if (!work.data) {
    return (
      <Screen underHeader centered>
        <EmptyState title={t('books.notFoundTitle')} body={t('books.notFoundBody')} />
      </Screen>
    );
  }
  return <BookDetailBody work={work.data} />;
}

function BookDetailBody({ work }: { work: Work }) {
  const { t } = useTranslation();
  const editions = useEditions(work.id);
  const wide = useWide();
  const [showEditions, setShowEditions] = useState(false);
  const [editionId, setEditionId] = useState<string | null>(null);
  const edition = editions.data?.find((e) => e.id === editionId) ?? null;
  const userId = useUserId();
  const shelf = useMyShelfEntry(work.id);
  const myCover = useOwnerCover(userId, work.id);
  // The better you scored it, the brighter its light.
  const score = useMyRankedBooks().data?.find((b) => b.workId === work.id)?.score;
  const light = score == null ? 0.7 : 0.5 + score / 20;
  const primaryAuthor = work.authors[0]?.name ?? null;
  // The edition being looked at, else the cover your library shows, else the book's default.
  const cover = olCover(
    edition ? (edition.cover_id ?? work.default_cover_id) : (myCover.data ?? work.default_cover_id),
  );
  const summary = edition ? editionSummary(t, edition) : null;
  const chosen = editions.data?.find((e) => e.id === shelf.data?.cover_edition_id) ?? null;

  return (
    <Screen underHeader wide={wide}>
      {/* A wide window puts the cover beside everything else. */}
      <View style={wide ? [styles.beside, behind] : styles.column}>
        <View style={[styles.hero, behind]}>
          <Spotlight strength={light}>
            <BookCover
              title={work.title}
              author={primaryAuthor}
              cover={cover}
              width={wide ? 350 : 196}
              natural
            />
          </Spotlight>
        </View>
        <View style={[styles.column, wide && styles.details]}>
          <View style={styles.heading}>
            <AppText variant={wide ? 'poster' : 'title'} accessibilityRole="header">
              {work.title}
            </AppText>
            {work.subtitle ? (
              <AppText variant="lead" color="mutedInk">
                {work.subtitle}
              </AppText>
            ) : null}
            {work.authors.length > 0 ? <AuthorLinks authors={work.authors} /> : null}
            {work.first_published_year ? (
              <AppText variant="caption" color="mutedInk">
                {t('books.firstPublished', { year: work.first_published_year })}
              </AppText>
            ) : null}
          </View>

          <BookRankingSection workId={work.id} />
          <BookLibrarySection workId={work.id} />
          <BookReviewsSection workId={work.id} />

          {work.description ? (
            <View style={styles.section}>
              <AppText variant="heading" accessibilityRole="header">
                {t('books.about')}
              </AppText>
              <ExpandableText text={work.description} />
            </View>
          ) : null}

          {summary ? (
            <View style={styles.section}>
              <AppText variant="label" color="mutedInk">
                {t('books.selectedEdition')}
              </AppText>
              <AppText variant="bodyStrong">{summary.heading || t('books.unknownEdition')}</AppText>
              {summary.publisher ? <AppText color="mutedInk">{summary.publisher}</AppText> : null}
              {summary.details ? (
                <AppText variant="caption" color="mutedInk">
                  {summary.details}
                </AppText>
              ) : null}
              {/* Until the shelf loads we can't say; BookLibrarySection shows its error. */}
              {edition?.cover_id && userId && shelf.data !== undefined ? (
                <CoverChoice
                  workId={work.id}
                  edition={edition}
                  shelved={shelf.data !== null}
                  isChosen={edition.id === chosen?.id}
                  onChosen={() => setEditionId(null)}
                />
              ) : null}
            </View>
          ) : chosen?.cover_id ? (
            <YourCover workId={work.id} edition={chosen} />
          ) : null}

          {work.editionCount > 0 ? (
            <View style={styles.section}>
              <Button
                variant="secondary"
                label={
                  showEditions
                    ? t('books.hideEditions')
                    : `${t('books.showEditions')} · ${t('books.editionCount', {
                        count: work.editionCount,
                        formatted: formatNumber(work.editionCount),
                      })}`
                }
                onPress={() => setShowEditions((v) => !v)}
              />
              {showEditions && editions.data ? (
                <EditionPicker
                  editions={editions.data}
                  workTitle={work.title}
                  workCoverId={work.default_cover_id}
                  selectedId={editionId}
                  onSelect={(e) => {
                    setEditionId(e.id);
                    setShowEditions(false);
                  }}
                />
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    </Screen>
  );
}

// Under the edition being looked at (one with a cover): make its cover the one your library shows.
function CoverChoice({
  workId,
  edition,
  shelved,
  isChosen,
  onChosen,
}: {
  workId: string;
  edition: Edition;
  shelved: boolean;
  isChosen: boolean;
  onChosen: () => void;
}) {
  const { t } = useTranslation();
  const setCover = useSetCover();
  if (isChosen) {
    return (
      <AppText variant="caption" color="mutedInk">
        {t('books.isYourCover')}
      </AppText>
    );
  }
  if (!shelved) {
    return (
      <AppText variant="caption" color="mutedInk">
        {t('books.shelveToUseCover')}
      </AppText>
    );
  }
  return (
    <View style={styles.coverAction}>
      <Button
        variant="secondary"
        label={t('books.useThisCover')}
        loading={setCover.isPending}
        onPress={() => setCover.mutate({ workId, editionId: edition.id }, { onSuccess: onChosen })}
      />
      <FormMessage message={setCover.error ? errorMessage(t, setCover.error) : null} />
    </View>
  );
}

// The edition whose cover your library shows, with the way back to the book's default.
function YourCover({ workId, edition }: { workId: string; edition: Edition }) {
  const { t } = useTranslation();
  const setCover = useSetCover();
  const summary = editionSummary(t, edition);
  return (
    <View style={styles.section}>
      <AppText variant="label" color="mutedInk">
        {t('books.yourCover')}
      </AppText>
      <AppText variant="bodyStrong">{summary.heading || t('books.unknownEdition')}</AppText>
      {summary.publisher ? <AppText color="mutedInk">{summary.publisher}</AppText> : null}
      <AppText variant="caption" color="mutedInk">
        {t('books.isYourCover')}
      </AppText>
      <View style={styles.coverAction}>
        <Button
          variant="ghost"
          label={t('books.useDefaultCover')}
          loading={setCover.isPending}
          onPress={() => setCover.mutate({ workId, editionId: null })}
        />
        <FormMessage message={setCover.error ? errorMessage(t, setCover.error) : null} />
      </View>
    </View>
  );
}

function AuthorLinks({ authors }: { authors: Work['authors'] }) {
  const { t } = useTranslation();
  return (
    <View style={styles.authors}>
      <AppText color="mutedInk">{t('books.by')}</AppText>
      {authors.map((author, i) => (
        <Pressable
          key={author.id}
          onPress={() => router.push({ pathname: '/author/[id]', params: { id: author.id } })}
          accessibilityRole="link"
          accessibilityLabel={t('books.authorLink', { name: author.name })}
          hitSlop={6}
        >
          <AppText color="accent" variant="bodyStrong">
            {author.name}
            {i < authors.length - 1 ? ',' : ''}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  column: { gap: space.lg },
  beside: { flexDirection: 'row', alignItems: 'flex-start', gap: 64, paddingStart: space.xxl },
  details: { flex: 1, maxWidth: 640, paddingTop: LAMP_SPACE },
  hero: { paddingTop: LAMP_SPACE + space.md, paddingBottom: space.sm },
  heading: { gap: space.xs },
  authors: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: space.xs,
  },
  section: { gap: space.sm },
  coverAction: { gap: space.xs, alignItems: 'flex-start' },
});
