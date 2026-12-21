// Shelves and diary on a profile. Works for any user the viewer can see; RLS decides.
import { SHELF_STATUSES, type ShelfStatus } from '@shared/schemas/library';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { EmptyState } from '@/components/ui/empty-state';
import { LoadError } from '@/components/ui/load-error';
import { Segmented } from '@/components/ui/segmented';
import { useUserId } from '@/features/auth/auth-provider';
import { formatNumber } from '@/i18n/format';
import { radius, space, useColors } from '@/theme';

import { useDiary, useShelf, useShelfCounts } from './queries';
import { ReadRow } from './read-row';
import { ShelfGrid, WorkLine } from './shelf-grid';

type Tab = 'shelves' | 'diary';

export function ProfileLibrary({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>('shelves');
  return (
    <View style={styles.container}>
      <Segmented
        options={[
          { value: 'shelves', label: t('library.tabs.shelves') },
          { value: 'diary', label: t('library.tabs.diary') },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'shelves' ? <Shelves userId={userId} /> : <Diary userId={userId} />}
    </View>
  );
}

function Shelves({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const colors = useColors();
  const counts = useShelfCounts(userId);
  const [status, setStatus] = useState<ShelfStatus>('read');
  const shelf = useShelf(userId, status);

  return (
    <View style={styles.container}>
      <View style={styles.chips} accessibilityRole="tablist">
        {SHELF_STATUSES.map((s) => {
          const selected = s === status;
          const count = counts.data?.[s];
          return (
            <Pressable
              key={s}
              onPress={() => setStatus(s)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              style={[
                styles.chip,
                {
                  borderColor: selected ? colors.ink : colors.outline,
                  backgroundColor: selected ? colors.shelf : 'transparent',
                },
              ]}
            >
              <AppText variant="label" color={selected ? 'ink' : 'fadedInk'}>
                {t(`library.shelves.${s}`)}
                {count === undefined ? '' : ` · ${formatNumber(count)}`}
              </AppText>
            </Pressable>
          );
        })}
      </View>
      {shelf.isPending ? (
        <ActivityIndicator color={colors.oxblood} accessibilityLabel={t('common.loading')} />
      ) : shelf.isError && !shelf.data ? (
        <LoadError error={shelf.error} onRetry={() => void shelf.refetch()} />
      ) : shelf.data && shelf.data.length > 0 ? (
        <ShelfGrid works={shelf.data.map((item) => item.work)} />
      ) : (
        <EmptyState title={t(`library.shelves.${status}`)} body={t('library.emptyShelf')} />
      )}
    </View>
  );
}

function Diary({ userId }: { userId: string }) {
  const { t } = useTranslation();
  const colors = useColors();
  const me = useUserId();
  const diary = useDiary(userId);
  if (diary.isPending) {
    return <ActivityIndicator color={colors.oxblood} accessibilityLabel={t('common.loading')} />;
  }
  if (diary.isError && !diary.data) {
    return <LoadError error={diary.error} onRetry={() => void diary.refetch()} />;
  }
  if (!diary.data || diary.data.length === 0) {
    return <EmptyState title={t('library.tabs.diary')} body={t('library.emptyDiary')} />;
  }
  return (
    <View>
      {diary.data.map((entry) => (
        <View key={entry.id} style={[styles.diaryEntry, { borderColor: colors.rule }]}>
          <WorkLine work={entry.work} />
          <ReadRow
            read={entry}
            onEdit={
              entry.user_id === me
                ? () =>
                    router.push({
                      pathname: '/log-read',
                      params: { workId: entry.work_id, readId: entry.id },
                    })
                : undefined
            }
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    minHeight: 36,
    justifyContent: 'center',
  },
  diaryEntry: { paddingTop: space.md, gap: space.xs },
});
