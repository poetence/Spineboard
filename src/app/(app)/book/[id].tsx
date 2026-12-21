import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { ExpandableText } from '@/components/ui/expandable-text';
import { Screen } from '@/components/ui/screen';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { EditionPicker, editionSummary } from '@/features/books/edition-picker';
import { type Work, useEditions, useWork } from '@/features/books/queries';
import { BookLibrarySection, BookReviewsSection } from '@/features/library/book-library-section';
import { BookRankingSection } from '@/features/ranking/book-ranking-section';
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
        <ActivityIndicator color={colors.oxblood} accessibilityLabel={t('common.loading')} />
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
  const [showEditions, setShowEditions] = useState(false);
  const [editionId, setEditionId] = useState<string | null>(null);
  const edition = editions.data?.find((e) => e.id === editionId) ?? null;
  const primaryAuthor = work.authors[0]?.name ?? null;
  const cover = olCover(edition?.cover_id ?? work.default_cover_id);
  const summary = edition ? editionSummary(t, edition) : null;

  return (
    <Screen underHeader>
      <View style={styles.hero}>
        <BookCover title={work.title} author={primaryAuthor} cover={cover} width={176} />
        <View style={styles.heading}>
          <AppText variant="title" accessibilityRole="header" style={styles.center}>
            {work.title}
          </AppText>
          {work.subtitle ? (
            <AppText variant="quote" color="fadedInk" style={styles.center}>
              {work.subtitle}
            </AppText>
          ) : null}
          {work.authors.length > 0 ? <AuthorLinks authors={work.authors} /> : null}
          {work.first_published_year ? (
            <AppText variant="caption" color="fadedInk" style={styles.center}>
              {t('books.firstPublished', { year: work.first_published_year })}
            </AppText>
          ) : null}
        </View>
      </View>

      <BookLibrarySection workId={work.id} />
      <BookRankingSection workId={work.id} />

      {summary ? (
        <View style={styles.section}>
          <AppText variant="label" color="fadedInk">
            {t('books.selectedEdition')}
          </AppText>
          <AppText variant="bodyStrong">{summary.heading || t('books.unknownEdition')}</AppText>
          {summary.publisher ? <AppText color="fadedInk">{summary.publisher}</AppText> : null}
          {summary.details ? (
            <AppText variant="caption" color="fadedInk">
              {summary.details}
            </AppText>
          ) : null}
        </View>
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

      {work.description ? (
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            {t('books.about')}
          </AppText>
          <ExpandableText text={work.description} />
        </View>
      ) : null}

      <BookReviewsSection workId={work.id} />
    </Screen>
  );
}

function AuthorLinks({ authors }: { authors: Work['authors'] }) {
  const { t } = useTranslation();
  return (
    <View style={styles.authors}>
      <AppText color="fadedInk">{t('books.by')}</AppText>
      {authors.map((author, i) => (
        <Pressable
          key={author.id}
          onPress={() => router.push({ pathname: '/author/[id]', params: { id: author.id } })}
          accessibilityRole="link"
          accessibilityLabel={t('books.authorLink', { name: author.name })}
          hitSlop={6}
        >
          <AppText color="oxblood" variant="bodyStrong">
            {author.name}
            {i < authors.length - 1 ? ',' : ''}
          </AppText>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: space.lg, paddingTop: space.sm },
  heading: { alignItems: 'center', gap: space.xs },
  center: { textAlign: 'center' },
  authors: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: space.xs,
  },
  section: { gap: space.sm },
});
