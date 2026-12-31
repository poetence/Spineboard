import type { SearchResult } from '@shared/books/types';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { FormMessage } from '@/components/ui/form-message';
import { Icon, type IconName } from '@/components/ui/icon';
import { LoadError } from '@/components/ui/load-error';
import { Screen } from '@/components/ui/screen';
import { behind } from '@/components/ui/spotlight';
import { Segmented } from '@/components/ui/segmented';
import { TextField } from '@/components/ui/text-field';
import { useBookSearch, useResolveBook } from '@/features/books/queries';
import { SearchResultRow } from '@/features/books/search-result-row';
import { useMyRankedBooks } from '@/features/ranking/queries';
import { PersonRow } from '@/features/social/person-row';
import { usePeopleSearch } from '@/features/social/queries';
import { peopleQuery } from '@/features/social/search';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatNumber } from '@/i18n/format';
import { errorMessage } from '@/lib/error-message';
import { radius, space, useColors } from '@/theme';

// The provider's id first: a result keeps it when opening the book gives it a work id.
function resultKey(result: SearchResult): string {
  return result.ref ? `${result.ref.source}:${result.ref.id}` : (result.workId ?? '');
}

const SEARCH_ICON: IconName = { ios: 'magnifyingglass', android: 'search', web: 'search' };
const SCAN_ICON: IconName = {
  ios: 'barcode.viewfinder',
  android: 'barcode_scanner',
  web: 'barcode_scanner',
};

type Mode = 'books' | 'people';

export default function Search() {
  const { t } = useTranslation();
  const colors = useColors();
  const params = useLocalSearchParams<{ mode?: string; q?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === 'people' ? 'people' : 'books');
  const [query, setQuery] = useState(params.q ?? '');
  const debounced = useDebouncedValue(query, 350);

  // A "Find people" link can switch an open Search tab to people, and a book search link (from
  // an import's not-found list) can fill in the query.
  const [lastParam, setLastParam] = useState(params.mode);
  if (params.mode !== lastParam) {
    setLastParam(params.mode);
    if (params.mode === 'people' || params.mode === 'books') setMode(params.mode);
  }
  const [lastQuery, setLastQuery] = useState(params.q);
  if (params.q !== lastQuery) {
    setLastQuery(params.q);
    if (params.q) {
      setMode('books');
      setQuery(params.q);
    }
  }

  return (
    <Screen inTabs>
      <AppText variant="title" accessibilityRole="header">
        {t('tabs.search')}
      </AppText>
      <Segmented
        options={[
          { value: 'books', label: t('search.modeBooks') },
          { value: 'people', label: t('search.modePeople') },
        ]}
        value={mode}
        onChange={setMode}
      />
      <View style={styles.field}>
        <View style={styles.flex}>
          <TextField
            icon={SEARCH_ICON}
            label={mode === 'books' ? t('search.label') : t('search.peopleLabel')}
            placeholder={mode === 'books' ? t('search.placeholder') : t('search.peoplePlaceholder')}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            inputMode="search"
            clearButtonMode="while-editing"
          />
        </View>
        {mode === 'books' && Platform.OS !== 'web' ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('search.scan')}
            accessibilityHint={t('search.scanHint')}
            onPress={() => router.push('/scan')}
            style={({ pressed }) => [
              styles.scan,
              { backgroundColor: colors.raised, opacity: pressed ? 0.8 : 1 },
            ]}
          >
            <Icon name={SCAN_ICON} size={26} color={colors.ink} />
          </Pressable>
        ) : null}
      </View>
      {mode === 'books' ? <BookResults query={debounced} /> : <PeopleResults query={debounced} />}
    </Screen>
  );
}

function BookResults({ query }: { query: string }) {
  const { t } = useTranslation();
  const colors = useColors();
  const search = useBookSearch(query);
  const resolve = useResolveBook();
  const ranked = useMyRankedBooks();
  const [opening, setOpening] = useState<string | null>(null);

  const trimmed = query.trim();
  const results = search.data?.results ?? [];
  const ranks = new Map(ranked.data?.map((b) => [b.workId, b.overallRank]));
  const showEmpty = trimmed.length < 2;

  async function open(result: SearchResult) {
    if (result.workId) {
      router.push({ pathname: '/book/[id]', params: { id: result.workId } });
      return;
    }
    if (!result.ref) return;
    setOpening(resultKey(result));
    try {
      const workId = await resolve.mutateAsync(result.ref);
      router.push({ pathname: '/book/[id]', params: { id: workId } });
    } catch {
      // Shown below via resolve.error.
    } finally {
      setOpening(null);
    }
  }

  return (
    <>
      {resolve.error ? <FormMessage tone="error" message={errorMessage(t, resolve.error)} /> : null}

      {showEmpty ? (
        <EmptyState title={t('search.emptyTitle')} body={t('search.emptyBody')} />
      ) : search.isPending ? (
        <ActivityIndicator
          color={colors.accent}
          style={styles.loading}
          accessibilityLabel={t('common.loading')}
        />
      ) : search.isError && !search.data ? (
        <LoadError error={search.error} onRetry={() => void search.refetch()} />
      ) : results.length === 0 ? (
        <EmptyState
          title={t('search.noResultsTitle')}
          body={t('search.noResultsBody', { query: trimmed })}
        />
      ) : (
        <View style={behind}>
          <AppText variant="caption" color="mutedInk" accessibilityLiveRegion="polite">
            {t('search.results', {
              count: results.length,
              formatted: formatNumber(results.length),
            })}
          </AppText>
          {search.data?.partial ? (
            <AppText variant="caption" color="mutedInk">
              {t('search.partial')}
            </AppText>
          ) : null}
          {results.map((result, i) => {
            const key = resultKey(result);
            return (
              <SearchResultRow
                key={key}
                result={result}
                featured={i === 0}
                rank={result.workId ? ranks.get(result.workId) : undefined}
                busy={opening === key}
                disabled={opening !== null && opening !== key}
                onPress={() => void open(result)}
              />
            );
          })}
        </View>
      )}
    </>
  );
}

function PeopleResults({ query }: { query: string }) {
  const { t } = useTranslation();
  const colors = useColors();
  const search = usePeopleSearch(query);

  if (peopleQuery(query) === null) {
    return <EmptyState title={t('search.peopleEmptyTitle')} body={t('search.peopleEmptyBody')} />;
  }
  if (search.isPending) {
    return (
      <ActivityIndicator
        color={colors.accent}
        style={styles.loading}
        accessibilityLabel={t('common.loading')}
      />
    );
  }
  if (search.isError && !search.data) {
    return <LoadError error={search.error} onRetry={() => void search.refetch()} />;
  }
  const people = search.data ?? [];
  if (people.length === 0) {
    return (
      <EmptyState
        title={t('search.noPeopleTitle')}
        body={t('search.noPeopleBody', { query: query.trim() })}
      />
    );
  }
  return (
    <View style={styles.results}>
      <AppText variant="caption" color="mutedInk" accessibilityLiveRegion="polite">
        {t('search.peopleResults', {
          count: people.length,
          formatted: formatNumber(people.length),
        })}
      </AppText>
      {people.map((person) => (
        <PersonRow key={person.id} person={person} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space.xxl },
  results: { gap: space.xs },
  flex: { flex: 1 },
  field: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  scan: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
});
