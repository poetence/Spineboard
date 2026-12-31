// The ranking flow (docs/PLAN.md §4.1): "How was it?" → binary insertion against the chosen
// bucket ("Which did you like more?") → result. The search runs on the device against a
// snapshot of the bucket, so every tap is instant; the answer is submitted once. If the list
// changed elsewhere meanwhile (409), we reload, replay the answers that still apply and only ask
// what we don't know yet.
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';

import { Announce } from '@/components/ui/announce';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { Screen } from '@/components/ui/screen';
import { behind, Glow, LAMP_SPACE, Spotlight } from '@/components/ui/spotlight';
import { BookCover, COVER_ASPECT } from '@/features/books/book-cover';
import { olCover } from '@/features/books/covers';
import type { WorkSummary } from '@/features/library/queries';
import { useMyProfile } from '@/features/profile/queries';
import { personBookPath, publicUrl, type ShareOutcome, shareLink } from '@/features/share/share';
import { useReducedMotion } from '@/hooks/use-reduced-motion';
import { formatNumber } from '@/i18n/format';
import { ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/error-message';
import { haptics } from '@/lib/haptics';
import { BUCKETS, type Bucket, SCORE_VISIBILITY_THRESHOLD } from '@/ranking/constants';
import { bucketForRating } from '@/ranking/score';
import {
  type Answer,
  comparisonsFor,
  maxComparisons,
  replayAnswers,
  resolve,
} from '@/ranking/search';
import { fontFamily, radius, space, useColors } from '@/theme';

import { formatScore } from './format';
import {
  type RankedBook,
  useMyRankedBooks,
  useRankInsert,
  useRankingVersion,
  useUnrankedReads,
} from './queries';
import { useRankedBookLabel } from './ranked-list';
import { FramedBook } from './ranked-wall';

type Snapshot = {
  bucket: Bucket;
  ids: string[];
  books: Map<string, WorkSummary>;
  version: number;
};

function snapshotOf(
  bucket: Bucket,
  ranked: readonly RankedBook[],
  subjectId: string,
  version: number,
): Snapshot {
  const entries = ranked
    .filter((b) => b.bucket === bucket && b.workId !== subjectId)
    .sort((a, b) => a.position - b.position);
  return {
    bucket,
    ids: entries.map((e) => e.workId),
    books: new Map(entries.map((e) => [e.workId, e.work])),
    version,
  };
}

type Props = {
  subject: WorkSummary;
  ranked: RankedBook[];
  version: number;
  rating: number | null;
  reload: () => Promise<{ ranked: RankedBook[]; version: number } | null>;
};

export function RankFlow({ subject, ranked, version, rating, reload }: Props) {
  const { t } = useTranslation();
  const insert = useRankInsert();
  const current = ranked.find((b) => b.workId === subject.id) ?? null;
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  // When the insert that placed the book was sent: the result only trusts list data newer than it.
  const [placedSince, setPlacedSince] = useState<number | null>(null);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  // One insert in flight at a time: the second tap of a double tap on the last question (or on an
  // empty bucket) must not submit again. (A stale double tap on an earlier question is harmless:
  // both taps compute the same answers from the same render.)
  const submitting = useRef(false);

  function submit(snap: Snapshot, given: Answer[]) {
    const view = resolve(snap.ids.length, given);
    if (!view.done || submitting.current) return;
    submitting.current = true;
    const sentAt = Date.now();
    insert.mutate(
      {
        workId: subject.id,
        bucket: snap.bucket,
        position: view.index,
        expectedVersion: snap.version,
        comparisons: comparisonsFor(snap.ids, given),
      },
      {
        onSuccess: () => {
          submitting.current = false;
          setPlacedSince(sentAt);
        },
        onError: (error) => {
          submitting.current = false;
          if (error instanceof ApiError && error.code === 'ranking_conflict') {
            void recover(snap, given);
          }
        },
      },
    );
  }

  // Another device changed the list: reload it and keep every answer that still applies. If the
  // reload fails, say so and offer Try again / Undo (never retry with the stale version).
  async function recover(snap: Snapshot, given: Answer[]) {
    setRecoveryFailed(false);
    const fresh = await reload();
    if (!fresh) {
      setRecoveryFailed(true);
      return;
    }
    const known = new Map<string, Answer>();
    comparisonsFor(snap.ids, given).forEach((c, i) => known.set(c.opponentWorkId, given[i]!));
    const next = snapshotOf(snap.bucket, fresh.ranked, subject.id, fresh.version);
    const replayed = replayAnswers(next.ids, known);
    setSnapshot(next);
    setAnswers(replayed);
    setNotice(t('ranking.conflictNotice'));
    insert.reset();
    submit(next, replayed);
  }

  function chooseBucket(bucket: Bucket) {
    if (submitting.current || snapshot) return;
    haptics.select();
    const snap = snapshotOf(bucket, ranked, subject.id, version);
    setSnapshot(snap);
    setAnswers([]);
    setNotice(null);
    submit(snap, []);
  }

  function answer(a: Answer) {
    if (!snapshot || submitting.current) return;
    if (resolve(snapshot.ids.length, answers).done) return;
    const next = [...answers, a];
    setAnswers(next);
    submit(snapshot, next);
  }

  function undo() {
    if (submitting.current) return;
    setRecoveryFailed(false);
    insert.reset();
    if (answers.length === 0) {
      setSnapshot(null);
      return;
    }
    setAnswers(answers.slice(0, -1));
  }

  if (placedSince !== null) return <RankResult subjectId={subject.id} since={placedSince} />;

  if (!snapshot) {
    return (
      <BucketStep
        subject={subject}
        suggested={current?.bucket ?? bucketForRating(rating)}
        reranking={current !== null}
        onChoose={chooseBucket}
      />
    );
  }

  const view = resolve(snapshot.ids.length, answers);
  const conflict = insert.error instanceof ApiError && insert.error.code === 'ranking_conflict';
  const error = recoveryFailed
    ? t('ranking.reloadFailed')
    : insert.error && !conflict
      ? errorMessage(t, insert.error)
      : null;

  if (view.done || insert.isPending) {
    return (
      <Screen centered underHeader>
        {error ? (
          <View style={styles.gap}>
            <FormMessage message={error} />
            <Button
              label={t('common.tryAgain')}
              onPress={() =>
                recoveryFailed ? void recover(snapshot, answers) : submit(snapshot, answers)
              }
            />
            <Button centered variant="ghost" label={t('ranking.undo')} onPress={undo} />
          </View>
        ) : (
          <View style={styles.placing}>
            <ActivityIndicator accessibilityLabel={t('ranking.placing')} />
            <AppText color="mutedInk">{t('ranking.placing')}</AppText>
          </View>
        )}
      </Screen>
    );
  }

  const opponent = snapshot.books.get(snapshot.ids[view.pivot]!)!;
  return (
    // A fresh step per pair: its pick motion and the screen-reader announcement start over.
    <CompareStep
      key={`${opponent.id}:${answers.length}`}
      subject={subject}
      opponent={opponent}
      remaining={maxComparisons(view.hi - view.lo)}
      notice={notice}
      onAnswer={answer}
      onUndo={undo}
    />
  );
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/ranked');
}

function BucketStep({
  subject,
  suggested,
  reranking,
  onChoose,
}: {
  subject: WorkSummary;
  suggested: Bucket | null;
  reranking: boolean;
  onChoose: (bucket: Bucket) => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <Screen underHeader>
      <View style={[styles.subject, behind]}>
        <Spotlight>
          <BookCover
            title={subject.title}
            author={subject.author}
            cover={olCover(subject.cover_id)}
            width={150}
          />
        </Spotlight>
        <View style={styles.subjectText}>
          <AppText variant="heading" numberOfLines={2} style={styles.center}>
            {subject.title}
          </AppText>
          {subject.author ? (
            <AppText color="mutedInk" style={styles.center}>
              {subject.author}
            </AppText>
          ) : null}
        </View>
      </View>
      <AppText variant="title" accessibilityRole="header" style={styles.center}>
        {t('ranking.howWasIt')}
      </AppText>
      {reranking ? (
        <AppText color="mutedInk" style={styles.center}>
          {t('ranking.rerankHint')}
        </AppText>
      ) : null}
      <View style={styles.gap}>
        {BUCKETS.map((bucket) => {
          const isSuggested = bucket === suggested;
          return (
            <Pressable
              key={bucket}
              onPress={() => onChoose(bucket)}
              accessibilityRole="button"
              accessibilityLabel={t(`ranking.buckets.${bucket}`)}
              accessibilityHint={
                isSuggested
                  ? reranking
                    ? t('ranking.currentBucket')
                    : t('ranking.suggested')
                  : undefined
              }
              style={({ pressed }) => [
                styles.bucket,
                {
                  backgroundColor: isSuggested ? colors.accent : colors.raised,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              {/* The frame this feeling gives the book on the wall. */}
              <View
                style={[
                  styles.swatch,
                  { borderColor: isSuggested ? colors.onAccent : colors[bucket] },
                ]}
              />
              <View style={styles.flex}>
                <AppText variant="heading" color={isSuggested ? 'onAccent' : 'ink'}>
                  {t(`ranking.buckets.${bucket}`)}
                </AppText>
                {isSuggested ? (
                  <AppText variant="caption" color="onAccent">
                    {reranking ? t('ranking.currentBucket') : t('ranking.suggested')}
                  </AppText>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      <Button centered variant="ghost" label={t('ranking.skip')} onPress={close} />
    </Screen>
  );
}

// Picking a cover settles it: the pick lifts a little, the other book fades, then the next pair
// arrives (fading in). With reduce motion on, none of that: the next pair appears at once.
const PICK_MS = 180;
const ARRIVE_MS = 200;
const useNativeDriver = Platform.OS !== 'web';

const PAIR_COVER = 180;

function CompareStep({
  subject,
  opponent,
  remaining,
  notice,
  onAnswer,
  onUndo,
}: {
  subject: WorkSummary;
  opponent: WorkSummary;
  remaining: number;
  notice: string | null;
  onAnswer: (a: Answer) => void;
  onUndo: () => void;
}) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const [picked, setPicked] = useState<'better' | 'worse' | null>(null);
  // Animated values live for the whole step (state, not refs, so render may read them).
  const [pick] = useState(() => new Animated.Value(0));
  const [arrive] = useState(() => new Animated.Value(reduced ? 1 : 0));

  useEffect(() => {
    if (reduced) arrive.setValue(1);
    else
      Animated.timing(arrive, {
        toValue: 1,
        duration: ARRIVE_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }).start();
  }, [arrive, reduced]);

  function choose(a: Answer) {
    if (picked) return;
    haptics.select();
    if (reduced || a === 'too_close') {
      onAnswer(a);
      return;
    }
    setPicked(a);
    Animated.timing(pick, {
      toValue: 1,
      duration: PICK_MS,
      easing: Easing.out(Easing.cubic),
      useNativeDriver,
    }).start(({ finished }) => {
      if (finished) onAnswer(a);
    });
  }

  const lift = {
    transform: [{ scale: pick.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }],
  };
  const fade = { opacity: pick.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }) };
  const arriving = {
    opacity: arrive,
    transform: [{ translateY: arrive.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
  };
  const motion = (side: 'better' | 'worse') =>
    picked === null ? undefined : picked === side ? lift : fade;

  return (
    <Screen underHeader>
      <Announce
        message={`${t('ranking.announcePair', { subject: subject.title, opponent: opponent.title })} ${t('ranking.remaining', { count: remaining })}`}
      />
      <AppText variant="title" accessibilityRole="header" style={styles.center}>
        {t('ranking.whichMore')}
      </AppText>
      <AppText color="mutedInk" style={styles.center}>
        {t('ranking.remaining', { count: remaining })}
      </AppText>
      {notice ? (
        <AppText color="accent" style={styles.center}>
          {notice}
        </AppText>
      ) : null}
      <View style={[styles.pair, behind]}>
        {/* Both lights go under both books, or one would shine over the other's cover. */}
        <View style={[StyleSheet.absoluteFill, styles.lights]}>
          <Animated.View style={[styles.flex, picked === 'worse' && fade]}>
            <View style={styles.light}>
              <Glow />
            </View>
          </Animated.View>
          <Animated.View style={[styles.flex, picked === 'better' && fade]}>
            <View style={styles.light}>
              <Glow />
            </View>
          </Animated.View>
        </View>
        <Animated.View style={[styles.flex, motion('better')]}>
          <Choice work={subject} onPress={() => choose('better')} />
        </Animated.View>
        <Animated.View style={[styles.flex, arriving]}>
          <Animated.View style={motion('worse')}>
            <Choice work={opponent} onPress={() => choose('worse')} />
          </Animated.View>
        </Animated.View>
      </View>
      <Button
        variant="secondary"
        label={t('ranking.tooClose')}
        onPress={() => choose('too_close')}
      />
      <View style={styles.row}>
        <View style={styles.flex}>
          <Button centered variant="ghost" label={t('ranking.undo')} onPress={onUndo} />
        </View>
        <View style={styles.flex}>
          <Button centered variant="ghost" label={t('ranking.skip')} onPress={close} />
        </View>
      </View>
    </Screen>
  );
}

function Choice({ work, onPress }: { work: WorkSummary; onPress: () => void }) {
  const { t } = useTranslation();
  const [width, setWidth] = useState(0);
  return (
    <Pressable
      onPress={onPress}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="button"
      accessibilityLabel={t('ranking.pick', { title: work.title })}
      style={({ pressed }) => [styles.choice, { opacity: pressed ? 0.75 : 1 }]}
    >
      {width > 0 ? (
        <BookCover
          title={work.title}
          author={work.author}
          cover={olCover(work.cover_id)}
          width={Math.min(width, PAIR_COVER)}
        />
      ) : null}
      <AppText variant="heading" numberOfLines={2} style={styles.choiceTitle}>
        {work.title}
      </AppText>
      {work.author ? (
        <AppText variant="caption" color="mutedInk" numberOfLines={1} style={styles.center}>
          {work.author}
        </AppText>
      ) : null}
    </Pressable>
  );
}

// Reads the refreshed list (the mutation invalidates it) to show where the book landed.
function RankResult({ subjectId, since }: { subjectId: string; since: number }) {
  const { t } = useTranslation();
  const ranked = useMyRankedBooks();
  const version = useRankingVersion();
  // Next up, for ranking a backlog (an import, say) one after another.
  const toRank = useUnrankedReads().unranked.filter((w) => w.id !== subjectId);
  const next = toRank[0];
  const list = ranked.data ?? [];
  const index = list.findIndex((b) => b.workId === subjectId);
  const entry = index >= 0 ? list[index] : null;

  // Show the list once it has been loaded since the insert was sent; later background refetches
  // (and their failures) don't matter. Until then: a spinner while it loads, and if it can't
  // load, say the book is placed and offer Try again or Done (never an endless spinner, never a
  // stale position: a re-ranked book is still at its old place in the cached list).
  // The version has to be new too: the next book is ranked against it, and an old one would look
  // like a change made on another device.
  const fresh = ranked.dataUpdatedAt >= since && version.dataUpdatedAt >= since;
  if (!fresh || !entry) {
    return (
      <Screen centered underHeader>
        {ranked.isFetching || version.isFetching ? (
          <ActivityIndicator accessibilityLabel={t('common.loading')} />
        ) : (
          <View style={styles.gap}>
            <FormMessage message={t('ranking.placedLoadFailed')} />
            <Button
              label={t('common.tryAgain')}
              onPress={() => {
                void ranked.refetch();
                void version.refetch();
              }}
            />
            <Button centered variant="ghost" label={t('common.done')} onPress={close} />
          </View>
        )}
      </Screen>
    );
  }
  const above = list[index - 1];
  const below = list[index + 1];
  const rank = formatNumber(entry.overallRank);
  const headline =
    entry.score === null
      ? t('ranking.resultRank', { rank })
      : t('ranking.resultRankScore', { rank, score: formatScore(entry.score) });
  const feeling = t(`ranking.buckets.${entry.bucket}`);
  return (
    <Screen underHeader>
      <Placed message={`${t('ranking.placed', { title: entry.work.title })} ${headline}`} />
      <View>
        <AppText
          accessibilityRole="header"
          accessibilityLabel={headline}
          color={entry.bucket}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.2}
          style={[styles.center, styles.bigRank]}
        >
          {t('ranking.rankNumber', { rank })}
        </AppText>
        <AppText variant="lead" style={styles.center}>
          {t('ranking.placed', { title: entry.work.title })}
        </AppText>
        <AppText color="mutedInk" style={styles.center}>
          {entry.score === null
            ? t('ranking.scoresSoon', {
                count: SCORE_VISIBILITY_THRESHOLD - list.length,
                formatted: formatNumber(SCORE_VISIBILITY_THRESHOLD - list.length),
              })
            : t('ranking.scoreAndFeeling', { score: formatScore(entry.score), feeling })}
        </AppText>
      </View>
      <View style={[styles.hung, behind]}>
        <View style={styles.side}>{above ? <Beside book={above} /> : null}</View>
        <Spotlight>
          <BookCover
            title={entry.work.title}
            author={entry.work.author}
            cover={olCover(entry.work.cover_id)}
            width={140}
          />
        </Spotlight>
        <View style={styles.side}>{below ? <Beside book={below} /> : null}</View>
      </View>
      {above || below ? (
        <View style={styles.row}>
          <View style={styles.flex}>
            {above ? <Neighbour label={t('ranking.above')} book={above} /> : null}
          </View>
          <View style={[styles.flex, styles.end]}>
            {below ? <Neighbour label={t('ranking.below')} book={below} /> : null}
          </View>
        </View>
      ) : null}
      <ShareRanking entry={entry} />
      {next ? (
        <Button
          label={t('ranking.rankNext', {
            count: toRank.length,
            formatted: formatNumber(toRank.length),
          })}
          onPress={() => router.replace({ pathname: '/rank', params: { workId: next.id } })}
        />
      ) : null}
      {next ? (
        <Button centered variant="ghost" label={t('common.done')} onPress={close} />
      ) : (
        <Button label={t('common.done')} onPress={close} />
      )}
    </Screen>
  );
}

// The moment a book lands: one success tick, and the result read out to screen readers.
function Placed({ message }: { message: string }) {
  useEffect(() => haptics.success(), []);
  return <Announce message={message} />;
}

// Shares a link to the public page for this book on my list (it shows the rank, score and
// review, within my privacy setting).
function ShareRanking({ entry }: { entry: RankedBook }) {
  const { t } = useTranslation();
  const { data: profile } = useMyProfile();
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  if (!profile?.username) return null;
  const username = profile.username;
  const url = publicUrl(personBookPath(username, entry.workId));
  const message =
    entry.score === null
      ? t('share.rankedMessage', { title: entry.work.title, rank: formatNumber(entry.overallRank) })
      : t('share.rankedMessageScore', {
          title: entry.work.title,
          rank: formatNumber(entry.overallRank),
          score: formatScore(entry.score),
        });
  return (
    <View style={styles.gap}>
      <Button
        variant="secondary"
        label={t('share.action')}
        onPress={() => void shareLink(message, url).then(setOutcome, () => setOutcome(null))}
      />
      {outcome === 'copied' ? <FormMessage tone="success" message={t('share.copied')} /> : null}
      {outcome === 'manual' ? (
        <View style={styles.gap}>
          <AppText color="mutedInk">{t('share.copyManually')}</AppText>
          <AppText selectable variant="label">
            {url ? `${message} ${url}` : message}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

// A neighbour's cover. The text underneath says the same, so screen readers skip this.
function Beside({ book }: { book: RankedBook }) {
  return (
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <FramedBook book={book} width={72} />
    </View>
  );
}

function Neighbour({ label, book }: { label: string; book: RankedBook }) {
  const bookLabel = useRankedBookLabel();
  return (
    // A role, because on web a label on a plain element isn't read out.
    <View accessible role="group" accessibilityLabel={`${label}. ${bookLabel(book)}`}>
      <AppText variant="caption" color="mutedInk">
        {label}
      </AppText>
      <AppText variant="bodyStrong" numberOfLines={2}>
        {book.work.title}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: space.md },
  row: { flexDirection: 'row', gap: space.sm },
  center: { textAlign: 'center' },
  placing: { alignItems: 'center', gap: space.md },
  subject: { alignItems: 'center', gap: space.lg, paddingTop: LAMP_SPACE + space.xl },
  subjectText: { gap: space.xxs },
  bucket: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.lg,
    minHeight: 60,
    borderRadius: radius.md,
    paddingVertical: space.sm,
    paddingHorizontal: space.lg,
  },
  swatch: { width: 20, height: 28, borderWidth: 3 },
  pair: { flexDirection: 'row', gap: space.lg, alignItems: 'flex-start', marginVertical: space.lg },
  lights: { flexDirection: 'row', gap: space.lg, pointerEvents: 'none' },
  // The size and place of the cover it lights. Filling the row instead would put the titles
  // nearer the bright center, where they're hard to read.
  light: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: PAIR_COVER,
    aspectRatio: 1 / COVER_ASPECT,
    marginTop: space.sm,
  },
  choice: { flex: 1, alignItems: 'center', gap: space.xs, paddingVertical: space.sm },
  choiceTitle: { textAlign: 'center', marginTop: space.sm },
  bigRank: { fontFamily: fontFamily.display, fontSize: 88, lineHeight: 96, letterSpacing: -2 },
  hung: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    marginTop: LAMP_SPACE,
    marginBottom: space.md,
  },
  // Empty at the top or bottom of the list, so the new book stays in the middle.
  side: { width: 72 },
  end: { alignItems: 'flex-end' },
});
