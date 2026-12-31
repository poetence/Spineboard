import { Image } from 'expo-image';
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
import { authorPhotoUri, olCover } from '@/features/books/covers';
import { type Author, useAuthor } from '@/features/books/queries';
import { errorMessage } from '@/lib/error-message';
import { space, useColors } from '@/theme';

export default function AuthorPage() {
  const { t } = useTranslation();
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const author = useAuthor(id);

  if (author.isPending) {
    return (
      <Screen underHeader centered>
        <ActivityIndicator color={colors.accent} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }
  if (author.isError && author.data === undefined) {
    return (
      <Screen underHeader centered>
        <EmptyState
          title={t('author.loadFailed')}
          body={errorMessage(t, author.error)}
          action={<Button label={t('common.tryAgain')} onPress={() => void author.refetch()} />}
        />
      </Screen>
    );
  }
  if (!author.data) {
    return (
      <Screen underHeader centered>
        <EmptyState title={t('author.notFoundTitle')} body={t('author.notFoundBody')} />
      </Screen>
    );
  }
  return <AuthorBody author={author.data} />;
}

const GRID_COLUMNS = 3;

function AuthorBody({ author }: { author: Author }) {
  const { t } = useTranslation();
  const colors = useColors();
  const photo = authorPhotoUri(author.photo_cover_id, 'M');
  const [photoFailed, setPhotoFailed] = useState(false);
  const [gridWidth, setGridWidth] = useState(0);
  const coverWidth = gridWidth
    ? Math.floor((gridWidth - space.md * (GRID_COLUMNS - 1)) / GRID_COLUMNS)
    : 0;

  return (
    <Screen underHeader>
      <View style={styles.header}>
        {photo && !photoFailed ? (
          <Image
            source={{ uri: photo }}
            style={[styles.photo, { backgroundColor: colors.surface }]}
            contentFit="cover"
            cachePolicy="disk"
            onError={() => setPhotoFailed(true)}
            accessibilityLabel={t('author.photoAlt', { name: author.name })}
          />
        ) : null}
        <AppText variant="title" accessibilityRole="header" style={styles.center}>
          {author.name}
        </AppText>
      </View>

      {author.bio ? (
        <View style={styles.section}>
          <AppText variant="heading" accessibilityRole="header">
            {t('author.about')}
          </AppText>
          <ExpandableText text={author.bio} />
        </View>
      ) : null}

      <View style={styles.section}>
        <AppText variant="heading" accessibilityRole="header">
          {t('author.worksTitle')}
        </AppText>
        <AppText variant="caption" color="mutedInk">
          {t('author.worksBody', { name: author.name })}
        </AppText>
        <View style={styles.grid} onLayout={(e) => setGridWidth(e.nativeEvent.layout.width)}>
          {coverWidth > 0
            ? author.works.map((work) => (
                <Pressable
                  key={work.id}
                  onPress={() => router.push({ pathname: '/book/[id]', params: { id: work.id } })}
                  accessibilityRole="button"
                  accessibilityLabel={t('books.openBookBy', {
                    title: work.title,
                    author: author.name,
                  })}
                  style={[styles.gridItem, { width: coverWidth }]}
                >
                  <BookCover
                    title={work.title}
                    author={author.name}
                    cover={olCover(work.default_cover_id)}
                    width={coverWidth}
                  />
                  <AppText variant="caption" numberOfLines={2}>
                    {work.title}
                  </AppText>
                </Pressable>
              ))
            : null}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: space.md, paddingTop: space.sm },
  photo: { width: 112, height: 112, borderRadius: 56 },
  center: { textAlign: 'center' },
  section: { gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  gridItem: { gap: space.xs },
});
