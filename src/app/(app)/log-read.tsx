// The log-a-read sheet: start, finish or edit one read of a book (dates, half-star rating,
// review, spoiler flag, re-read). Saving also moves the book's shelf (see api.log_read).
import { logReadSchema, READ_STATUSES, REVIEW_MAX, type ReadStatus } from '@shared/schemas/library';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { FormMessage } from '@/components/ui/form-message';
import { LoadError } from '@/components/ui/load-error';
import { EmptyState } from '@/components/ui/empty-state';
import { Screen } from '@/components/ui/screen';
import { TextField } from '@/components/ui/text-field';
import { Toggle } from '@/components/ui/toggle';
import { BookCover } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import { EditionPicker, editionSummary } from '@/features/books/edition-picker';
import { useEditions, useWork, type Work } from '@/features/books/queries';
import {
  type Read,
  useDeleteRead,
  useLogRead,
  useMyReadsForWork,
  useMyShelfEntry,
} from '@/features/library/queries';
import { useMyRankedBooks } from '@/features/ranking/queries';
import { StarRatingInput } from '@/features/library/stars';
import { formatNumber } from '@/i18n/format';
import { todayIso } from '@/lib/dates';
import { errorMessage, fieldErrors } from '@/lib/error-message';
import { haptics } from '@/lib/haptics';
import { radius, space, useColors } from '@/theme';

export default function LogReadScreen() {
  const { t } = useTranslation();
  const colors = useColors();
  const { workId, readId } = useLocalSearchParams<{ workId: string; readId?: string }>();
  const work = useWork(workId);
  const reads = useMyReadsForWork(workId);
  const shelf = useMyShelfEntry(workId);
  const ranked = useMyRankedBooks();

  if (work.isPending || reads.isPending || shelf.isPending) {
    return (
      <Screen centered underHeader>
        <ActivityIndicator color={colors.oxblood} accessibilityLabel={t('common.loading')} />
      </Screen>
    );
  }
  // Only when there's nothing to show: a failed background refetch keeps the cached data, and
  // must never throw away a half-written review.
  if ((work.isError && !work.data) || (reads.isError && !reads.data)) {
    return (
      <Screen centered underHeader>
        <LoadError
          error={work.error ?? reads.error}
          onRetry={() => {
            void work.refetch();
            void reads.refetch();
          }}
        />
      </Screen>
    );
  }
  if (!work.data || !reads.data) {
    return (
      <Screen centered underHeader>
        <EmptyState title={t('books.notFoundTitle')} body={t('books.notFoundBody')} />
      </Screen>
    );
  }

  // Editing: the read asked for, or else the one in progress (so "log" finishes it).
  const existing =
    reads.data.find((r) => r.id === readId) ??
    (readId ? undefined : reads.data.find((r) => r.status === 'in_progress'));
  const hasFinishedBefore = reads.data.some(
    (r) => r.status === 'finished' && r.id !== existing?.id,
  );

  return (
    <LogReadForm
      key={existing?.id ?? 'new'}
      work={work.data}
      existing={existing ?? null}
      defaultEditionId={shelf.data?.edition_id ?? null}
      coverEditionId={shelf.data?.cover_edition_id ?? null}
      hasFinishedBefore={hasFinishedBefore}
      // Unknown (still loading or failed) counts as ranked, so we never prompt twice.
      isRanked={!ranked.data || ranked.data.some((b) => b.workId === workId)}
    />
  );
}

function LogReadForm({
  work,
  existing,
  defaultEditionId,
  coverEditionId,
  hasFinishedBefore,
  isRanked,
}: {
  work: Work;
  existing: Read | null;
  defaultEditionId: string | null;
  coverEditionId: string | null;
  hasFinishedBefore: boolean;
  isRanked: boolean;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const logRead = useLogRead();
  const deleteRead = useDeleteRead();
  const editions = useEditions(work.id);
  const today = todayIso();

  // Finishing an in-progress read is the common case, so it opens as "finished, today".
  const finishing = existing?.status === 'in_progress';
  const [status, setStatus] = useState<ReadStatus>(
    existing && !finishing ? existing.status : 'finished',
  );
  const [startedOn, setStartedOn] = useState<string | null>(existing?.started_on ?? null);
  const [finishedOn, setFinishedOn] = useState<string | null>(
    existing && !finishing ? existing.finished_on : today,
  );
  const [rating, setRating] = useState<number | null>(
    existing?.rating == null ? null : Number(existing.rating),
  );
  const [review, setReview] = useState(existing?.review ?? '');
  const [hasSpoilers, setHasSpoilers] = useState(existing?.has_spoilers ?? false);
  const [isReread, setIsReread] = useState(existing?.is_reread ?? hasFinishedBefore);
  // A new read starts with your copy; an existing one keeps its own edition, even if it's "any".
  const [editionId, setEditionId] = useState<string | null>(
    existing ? existing.edition_id : defaultEditionId,
  );
  const [choosingEdition, setChoosingEdition] = useState(false);
  const [localErrors, setLocalErrors] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  const inProgress = status === 'in_progress';
  const edition = editions.data?.find((e) => e.id === editionId) ?? null;
  // The edition whose cover your library shows.
  const yourCover = editions.data?.find((e) => e.id === coverEditionId) ?? null;
  const serverFieldErrors = fieldErrors(t, logRead.error);
  const errors = { ...serverFieldErrors, ...localErrors };
  const serverError =
    logRead.error && Object.keys(serverFieldErrors).length === 0
      ? errorMessage(t, logRead.error)
      : deleteRead.error
        ? errorMessage(t, deleteRead.error)
        : null;

  // Opened from a link (e.g. a web refresh) there's nothing to go back to, so go to the book.
  function close() {
    if (router.canGoBack()) router.back();
    else router.replace({ pathname: '/book/[id]', params: { id: work.id } });
  }

  async function save() {
    const input = {
      ...(existing ? { readId: existing.id } : {}),
      workId: work.id,
      editionId,
      status,
      startedOn,
      finishedOn: inProgress ? null : finishedOn,
      rating: inProgress ? null : rating,
      review: review.trim() === '' ? null : review,
      hasSpoilers: review.trim() === '' ? false : hasSpoilers,
      isReread,
    };
    // Client-side Zod is for feedback only; the server validates again.
    const parsed = logReadSchema.safeParse(input);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? '');
        next[field] =
          field === 'finishedOn'
            ? t('library.errors.finishedBeforeStart')
            : t('errors.invalid_input');
      }
      setLocalErrors(next);
      return;
    }
    setLocalErrors({});
    try {
      await logRead.mutateAsync(input);
      haptics.success();
      // Finishing a book you haven't ranked yet goes straight to "How was it?" (PLAN §4.1).
      if (status === 'finished' && !isRanked) {
        router.replace({
          pathname: '/rank',
          params:
            rating === null ? { workId: work.id } : { workId: work.id, rating: String(rating) },
        });
      } else {
        close();
      }
    } catch {
      // Shown via logRead.error.
    }
  }

  async function remove() {
    if (!existing) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    try {
      await deleteRead.mutateAsync(existing.id);
      close();
    } catch {
      // Shown via deleteRead.error.
    }
  }

  return (
    <Screen underHeader>
      <View style={styles.bookRow}>
        <BookCover
          title={work.title}
          author={work.authors[0]?.name}
          cover={olCover(edition?.cover_id ?? yourCover?.cover_id ?? work.default_cover_id)}
          width={56}
        />
        <View style={styles.bookText}>
          <AppText variant="heading" numberOfLines={2}>
            {work.title}
          </AppText>
          {work.authors[0] ? (
            <AppText color="fadedInk" numberOfLines={1}>
              {work.authors.map((a) => a.name).join(', ')}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={styles.section}>
        <AppText variant="label">{t('library.status')}</AppText>
        <View style={styles.segments} accessibilityRole="radiogroup">
          {READ_STATUSES.map((s) => {
            const selected = s === status;
            return (
              <Pressable
                key={s}
                onPress={() => setStatus(s)}
                accessibilityRole="radio"
                accessibilityState={{ selected, checked: selected }}
                style={[
                  styles.segment,
                  {
                    backgroundColor: selected ? colors.oxblood : colors.shelf,
                    borderColor: selected ? colors.oxblood : colors.outline,
                  },
                ]}
              >
                <AppText variant="label" color={selected ? 'onOxblood' : 'ink'}>
                  {t(`library.readStatus.${s}`)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <DateField
        label={t('library.startedOn')}
        value={startedOn}
        onChange={setStartedOn}
        max={finishedOn && !inProgress ? finishedOn : today}
      />
      {!inProgress ? (
        <DateField
          label={status === 'dnf' ? t('library.stoppedOn') : t('library.finishedOn')}
          value={finishedOn}
          onChange={setFinishedOn}
          min={startedOn}
          error={errors.finishedOn}
        />
      ) : null}

      {!inProgress ? (
        <View style={styles.section}>
          <AppText variant="label">{t('library.rating')}</AppText>
          <StarRatingInput value={rating} onChange={setRating} />
          <AppText variant="caption" color="fadedInk">
            {t('library.ratingHint')}
          </AppText>
        </View>
      ) : null}

      <TextField
        label={t('library.review')}
        value={review}
        onChangeText={setReview}
        multiline
        maxLength={REVIEW_MAX}
        placeholder={t('library.reviewPlaceholder')}
        error={errors.review}
        hint={
          review.length > REVIEW_MAX * 0.9
            ? t('library.reviewRemaining', {
                count: REVIEW_MAX - review.length,
                formatted: formatNumber(REVIEW_MAX - review.length),
              })
            : undefined
        }
      />

      <ToggleRow
        label={t('library.hasSpoilers')}
        hint={t('library.hasSpoilersHint')}
        value={hasSpoilers}
        onChange={setHasSpoilers}
        disabled={review.trim() === ''}
      />
      <ToggleRow label={t('library.isReread')} value={isReread} onChange={setIsReread} />

      {editions.data && editions.data.length > 0 ? (
        <View style={styles.section}>
          <AppText variant="label">{t('library.edition')}</AppText>
          <View style={[styles.editionBox, { borderColor: colors.rule }]}>
            <AppText color={edition ? 'ink' : 'fadedInk'} style={styles.flex}>
              {edition
                ? editionSummary(t, edition).heading || t('books.unknownEdition')
                : t('library.anyEdition')}
            </AppText>
            <Pressable
              onPress={() => setChoosingEdition((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ expanded: choosingEdition }}
              hitSlop={8}
            >
              <AppText variant="label" color="oxblood">
                {choosingEdition ? t('common.done') : t('library.changeEdition')}
              </AppText>
            </Pressable>
          </View>
          {choosingEdition ? (
            <EditionPicker
              editions={editions.data}
              workTitle={work.title}
              workCoverId={work.default_cover_id}
              selectedId={editionId}
              onSelect={(e) => {
                setEditionId(e.id === editionId ? null : e.id);
                setChoosingEdition(false);
              }}
            />
          ) : null}
        </View>
      ) : null}

      <FormMessage message={serverError} />

      <View style={styles.actions}>
        <Button
          label={existing && !finishing ? t('common.save') : t('library.logIt')}
          onPress={() => void save()}
          loading={logRead.isPending}
        />
        {existing ? (
          <Button
            variant={confirmDelete ? 'danger' : 'ghost'}
            label={confirmDelete ? t('library.deleteConfirm') : t('library.deleteRead')}
            onPress={() => void remove()}
            loading={deleteRead.isPending}
          />
        ) : null}
      </View>
    </Screen>
  );
}

function ToggleRow({
  label,
  hint,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.toggle}>
      <View style={styles.flex}>
        <AppText color={disabled ? 'fadedInk' : 'ink'}>{label}</AppText>
        {hint ? (
          <AppText variant="caption" color="fadedInk">
            {hint}
          </AppText>
        ) : null}
      </View>
      <Toggle
        value={value && !disabled}
        onValueChange={onChange}
        disabled={disabled}
        accessibilityLabel={label}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bookRow: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  bookText: { flex: 1, gap: space.xxs },
  section: { gap: space.sm },
  segments: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  segment: {
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    minHeight: 40,
    justifyContent: 'center',
  },
  editionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: space.md,
  },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  actions: { gap: space.sm, paddingTop: space.sm },
});
