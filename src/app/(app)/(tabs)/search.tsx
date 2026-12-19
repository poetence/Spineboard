import type { SearchResult } from '@shared/books/types';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { useBookSearch, useResolveBook } from '@/features/books/queries';
import { SearchResultRow } from '@/features/books/search-result-row';
import { useDebouncedValue } from '@/hooks/use-debounced-value';
import { formatNumber } from '@/i18n/format';
import { errorMessage } from '@/lib/error-message';
import { space, useColors } from '@/theme';

function resultKey(result: SearchResult): string {
  return result.workId ?? `${result.ref?.source}:${result.ref?.id}`;
}

export default function Search() {
  const { t } = useTranslation();
  const colors = useColors();
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 350);
  const search = useBookSearch(debounced);
  const resolve = useResolveBook();
  const [opening, setOpening] = useState<string | null>(null);

  const trimmed = debounced.trim();
  const results = search.data?.results ?? [];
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
    <Screen>
      <AppText variant="title" accessibilityRole="header">
        {t('tabs.search')}
      </AppText>
      <TextField
        label={t('search.label')}
        placeholder={t('search.placeholder')}
        value={query}
        onChangeText={setQuery}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        inputMode="search"
        clearButtonMode="while-editing"
      />

      {resolve.error ? <FormMessage tone="error" message={errorMessage(t, resolve.error)} /> : null}

      {showEmpty ? (
        <EmptyState title={t('search.emptyTitle')} body={t('search.emptyBody')} />
      ) : search.isPending ? (
        <ActivityIndicator
          color={colors.oxblood}
          style={styles.loading}
          accessibilityLabel={t('common.loading')}
        />
      ) : search.isError ? (
        <EmptyState title={t('search.label')} body={errorMessage(t, search.error)} />
      ) : results.length === 0 ? (
        <EmptyState
          title={t('search.noResultsTitle')}
          body={t('search.noResultsBody', { query: trimmed })}
        />
      ) : (
        <View style={styles.results}>
          <AppText variant="caption" color="fadedInk" accessibilityLiveRegion="polite">
            {t('search.results', {
              count: results.length,
              formatted: formatNumber(results.length),
            })}
          </AppText>
          {search.data?.partial ? (
            <AppText variant="caption" color="fadedInk">
              {t('search.partial')}
            </AppText>
          ) : null}
          {results.map((result) => {
            const key = resultKey(result);
            return (
              <SearchResultRow
                key={key}
                result={result}
                busy={opening === key}
                disabled={opening !== null && opening !== key}
                onPress={() => void open(result)}
              />
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space.xxl },
  results: { gap: space.xs },
});
