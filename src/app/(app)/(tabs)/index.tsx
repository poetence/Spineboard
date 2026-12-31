import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { FormMessage } from '@/components/ui/form-message';
import { useUserId } from '@/features/auth/auth-provider';
import { FeedCard } from '@/features/feed/feed-card';
import { useHomeFeed } from '@/features/feed/queries';
import { errorMessage } from '@/lib/error-message';
import { maxContentWidth, space, useColors } from '@/theme';

export default function Home() {
  const { t } = useTranslation();
  const colors = useColors();
  const viewer = useUserId();
  const feed = useHomeFeed();
  const items = feed.data?.pages.flatMap((page) => page.items) ?? [];

  const newestBook = items.find((item) => item.work)?.id;

  const header = (
    <AppText variant="title" accessibilityRole="header" style={styles.title}>
      {t('tabs.home')}
    </AppText>
  );

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.flex, { backgroundColor: colors.wall }]}
    >
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <FeedCard item={item} viewerId={viewer} featured={item.id === newestBook} />
        )}
        contentContainerStyle={styles.content}
        ListHeaderComponent={header}
        ListEmptyComponent={
          feed.isPending ? (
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
  title: { paddingTop: space.xl, paddingBottom: space.sm },
  gap: { gap: space.md },
  footer: { paddingVertical: space.lg },
});
