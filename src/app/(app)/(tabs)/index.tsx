import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { behind } from '@/components/ui/spotlight';
import { FormMessage } from '@/components/ui/form-message';
import { useUserId } from '@/features/auth/auth-provider';
import { FeedCard } from '@/features/feed/feed-card';
import { FeedGallery, GALLERY_SIZE } from '@/features/feed/feed-gallery';
import { useHomeFeed } from '@/features/feed/queries';
import { useWide } from '@/hooks/use-wide';
import { errorMessage } from '@/lib/error-message';
import { maxContentWidth, space, useColors, wideContentWidth, widePadding } from '@/theme';

export default function Home() {
  const { t } = useTranslation();
  const colors = useColors();
  const viewer = useUserId();
  const wide = useWide();
  const [width, setWidth] = useState(0);
  const feed = useHomeFeed();
  const items = feed.data?.pages.flatMap((page) => page.items) ?? [];

  // A wide window hangs the newest books in a gallery, then the rest two to a row.
  const gallery = wide ? items.filter((item) => item.work).slice(0, GALLERY_SIZE) : [];
  const rows = wide ? items.filter((item) => !gallery.includes(item)) : items;
  const newestBook = items.find((item) => item.work)?.id;

  const header = (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={behind}>
      <AppText
        variant={wide ? 'hero' : 'title'}
        accessibilityRole="header"
        style={wide ? styles.wideTitle : styles.title}
      >
        {wide ? t('home.wideTitle') : t('tabs.home')}
      </AppText>
      {gallery.length > 0 ? (
        <View style={[styles.gallery, behind]}>
          <FeedGallery items={gallery} viewerId={viewer} width={width} />
        </View>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.flex, { backgroundColor: colors.wall }]}
    >
      <FlatList
        // The number of columns can't change on a mounted list.
        key={wide ? 'wide' : 'narrow'}
        numColumns={wide ? 2 : 1}
        columnWrapperStyle={wide ? styles.pair : undefined}
        data={rows}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={wide ? styles.half : undefined}>
            <FeedCard item={item} viewerId={viewer} featured={!wide && item.id === newestBook} />
          </View>
        )}
        contentContainerStyle={[styles.content, wide && styles.wide]}
        ListHeaderComponent={header}
        ListEmptyComponent={
          gallery.length > 0 ? undefined : feed.isPending ? (
            <ActivityIndicator color={colors.accent} accessibilityLabel={t('common.loading')} />
          ) : feed.isError ? (
            <View style={styles.gap}>
              <FormMessage message={errorMessage(t, feed.error)} />
              <Button label={t('common.tryAgain')} onPress={() => void feed.refetch()} />
            </View>
          ) : (
            <EmptyState
              title={t('home.emptyTitle')}
              body={t('home.emptyBody')}
              action={
                <Button
                  label={t('home.findPeople')}
                  onPress={() => router.push({ pathname: '/search', params: { mode: 'people' } })}
                />
              }
            />
          )
        }
        ListFooterComponent={
          feed.isFetchingNextPage ? (
            <ActivityIndicator accessibilityLabel={t('common.loading')} style={styles.footer} />
          ) : feed.isFetchNextPageError && items.length > 0 ? (
            <Button
              variant="ghost"
              label={t('feed.loadMoreFailed')}
              onPress={() => void feed.fetchNextPage()}
            />
          ) : undefined
        }
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage && !feed.isFetchNextPageError)
            void feed.fetchNextPage();
        }}
        onEndReachedThreshold={0.5}
        refreshControl={
          <RefreshControl
            refreshing={feed.isRefetching && !feed.isFetchingNextPage}
            onRefresh={() => void feed.refetch()}
            tintColor={colors.accent}
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: space.xl,
    paddingBottom: space.xxxl,
  },
  wide: { maxWidth: wideContentWidth, paddingHorizontal: widePadding },
  wideTitle: { paddingTop: space.xl, paddingBottom: space.xxl },
  gallery: { paddingBottom: space.xxxl },
  pair: { gap: widePadding },
  // Exactly half, so an odd last item doesn't stretch across.
  half: { width: '50%', maxWidth: (wideContentWidth - widePadding * 3) / 2, flexShrink: 1 },
  title: { paddingTop: space.xl, paddingBottom: space.sm },
  gap: { gap: space.md },
  footer: { paddingVertical: space.lg },
});
