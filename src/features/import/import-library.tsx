// Importing a Goodreads or StoryGraph export: choose the file, check what's in it, then send
// and process it in steps (the screen drives the import; it can be continued later).
import { IMPORT_MAX_ROWS, type ImportProgress } from '@shared/schemas/import';
import { REVIEW_MAX } from '@shared/schemas/library';
import { cleanTitle } from '@shared/books/match';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Announce } from '@/components/ui/announce';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { FormMessage } from '@/components/ui/form-message';
import { LoadError } from '@/components/ui/load-error';
import { Screen } from '@/components/ui/screen';
import { useUnrankedReads } from '@/features/ranking/queries';
import { formatDate, formatNumber } from '@/i18n/format';
import { errorMessage } from '@/lib/error-message';
import { radius, space, useColors } from '@/theme';

import {
  addRows,
  batches,
  cancelImport,
  type ImportSummary,
  processImport,
  settled,
  startImport,
  useImportProblems,
  useLatestImport,
  useRefreshAfterImport,
} from './queries';
import { readPickedFile } from './read-file';
import { type ParsedImport, parseExport } from './sources';

// Exports with every review in them run to a few megabytes; anything far bigger isn't one.
const MAX_FILE_BYTES = 50_000_000;
const PAUSE_MS = 15_000;

type Phase =
  | { kind: 'choose' }
  | { kind: 'reading' }
  | { kind: 'preview'; parsed: ParsedImport }
  | { kind: 'sending'; sent: number; total: number }
  | { kind: 'processing'; importId: string; total: number; progress: ImportProgress | null }
  | { kind: 'finished'; importId: string; progress: ImportProgress };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function ImportLibrary() {
  const { t } = useTranslation();
  const latest = useLatestImport();
  const refresh = useRefreshAfterImport();
  const [phase, setPhase] = useState<Phase>({ kind: 'choose' });
  const [error, setError] = useState<string | null>(null);
  // Each send or processing loop has a run number; starting another, stopping, or leaving the
  // screen moves it on, and a loop that sees a newer number stops.
  const run = useRef(0);
  // A double tap on Start lands twice before the screen changes: send once.
  const sending = useRef(false);
  useEffect(
    () => () => {
      run.current += 1;
    },
    [],
  );

  async function choose() {
    setError(null);
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['text/csv', 'text/comma-separated-values', 'application/vnd.ms-excel', 'text/plain'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    const asset = picked.canceled ? null : picked.assets[0];
    if (!asset) return;
    if ((asset.size ?? 0) > MAX_FILE_BYTES) {
      setError(t('import.tooBig'));
      return;
    }
    setPhase({ kind: 'reading' });
    try {
      const result = parseExport(await readPickedFile(asset));
      if (result.ok) {
        setPhase({ kind: 'preview', parsed: result.value });
        return;
      }
      setError(
        result.reason === 'too_many'
          ? t('import.tooMany', { max: formatNumber(IMPORT_MAX_ROWS) })
          : result.reason === 'empty'
            ? t('import.empty')
            : t('import.notAnExport'),
      );
    } catch {
      setError(t('import.unreadable'));
    }
    setPhase({ kind: 'choose' });
  }

  async function processing(importId: string, total: number) {
    const mine = ++run.current;
    setError(null);
    setPhase({ kind: 'processing', importId, total, progress: null });
    while (run.current === mine) {
      let progress: ImportProgress;
      try {
        progress = await processImport(importId);
      } catch (err) {
        if (run.current === mine) setError(errorMessage(t, err));
        return;
      }
      if (run.current !== mine) return;
      if (progress.status !== 'running') {
        setPhase({ kind: 'finished', importId, progress });
        refresh();
        return;
      }
      setPhase({ kind: 'processing', importId, total, progress });
      if (progress.paused) await sleep(PAUSE_MS);
    }
  }

  async function send(parsed: ParsedImport) {
    if (sending.current) return;
    sending.current = true;
    const mine = ++run.current;
    setError(null);
    const total = parsed.rows.length;
    setPhase({ kind: 'sending', sent: 0, total });
    try {
      const importId = await startImport(parsed.source, total);
      let sent = 0;
      for (const batch of batches(parsed.rows)) {
        await addRows(importId, batch);
        if (run.current !== mine) return;
        sent += batch.length;
        setPhase({ kind: 'sending', sent, total });
      }
      void processing(importId, total);
    } catch (err) {
      if (run.current !== mine) return;
      setError(errorMessage(t, err));
      setPhase({ kind: 'preview', parsed });
    } finally {
      sending.current = false;
    }
  }

  async function stop(importId: string) {
    run.current += 1;
    setError(null);
    try {
      const progress = await cancelImport(importId);
      setPhase({ kind: 'finished', importId, progress });
    } catch (err) {
      setError(errorMessage(t, err));
    }
    refresh();
  }

  return (
    <Screen underHeader>
      {phase.kind === 'choose' || phase.kind === 'reading' ? (
        <>
          <Intro />
          <FormMessage message={error} />
          <Button
            label={t('import.choose')}
            loading={phase.kind === 'reading'}
            onPress={() => void choose()}
          />
          {phase.kind === 'reading' ? <Announce message={t('import.readingFile')} /> : null}
          {latest.isError && latest.data === undefined ? (
            <LoadError error={latest.error} onRetry={() => void latest.refetch()} />
          ) : latest.data ? (
            <LatestImport
              latest={latest.data}
              onContinue={(id, total) => void processing(id, total)}
              onStop={(id) => void stop(id)}
            />
          ) : null}
        </>
      ) : phase.kind === 'preview' ? (
        <Preview
          parsed={phase.parsed}
          error={error}
          onStart={() => void send(phase.parsed)}
          onChooseAnother={() => void choose()}
        />
      ) : phase.kind === 'sending' ? (
        <Progress
          label={t('import.sending', {
            sent: formatNumber(phase.sent),
            total: formatNumber(phase.total),
          })}
          done={phase.sent}
          total={phase.total}
          error={error}
        />
      ) : phase.kind === 'processing' ? (
        <>
          <Progress
            label={t('import.finding', {
              done: formatNumber(phase.progress ? settled(phase.progress) : 0),
              total: formatNumber(phase.total),
            })}
            done={phase.progress ? settled(phase.progress) : 0}
            total={phase.total}
            error={error}
            note={phase.progress?.paused ? t('import.paused') : null}
          />
          {error ? (
            <Button
              label={t('common.tryAgain')}
              onPress={() => void processing(phase.importId, phase.total)}
            />
          ) : null}
          <Button
            variant="ghost"
            label={t('import.stop')}
            onPress={() => void stop(phase.importId)}
          />
        </>
      ) : (
        <Finished importId={phase.importId} progress={phase.progress} error={error} />
      )}
    </Screen>
  );
}

function Intro() {
  const { t } = useTranslation();
  return (
    <View style={styles.gap}>
      <AppText>{t('import.intro')}</AppText>
      <AppText variant="heading" accessibilityRole="header">
        {t('import.howHeading')}
      </AppText>
      <AppText color="fadedInk">{t('import.howGoodreads')}</AppText>
      <AppText color="fadedInk">{t('import.howStorygraph')}</AppText>
      <AppText color="fadedInk">{t('import.promise')}</AppText>
    </View>
  );
}

function LatestImport({
  latest,
  onContinue,
  onStop,
}: {
  latest: ImportSummary;
  onContinue: (importId: string, total: number) => void;
  onStop: (importId: string) => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const source = t(`import.source.${latest.source}`);
  if (latest.status === 'running') {
    const complete = latest.added >= latest.total;
    return (
      <View style={[styles.card, { borderColor: colors.outline }]}>
        <AppText>
          {complete ? t('import.resumeRunning', { source }) : t('import.resumeStalled', { source })}
        </AppText>
        {complete ? (
          <Button
            label={t('import.continue')}
            onPress={() => onContinue(latest.id, latest.total)}
          />
        ) : null}
        <Button variant="ghost" label={t('import.stop')} onPress={() => onStop(latest.id)} />
      </View>
    );
  }
  return (
    <View style={styles.gap}>
      <AppText color="fadedInk">
        {t('import.lastImport', { source, date: formatDate(latest.created_at) })}
      </AppText>
      <Problems importId={latest.id} />
    </View>
  );
}

function Preview({
  parsed,
  error,
  onStart,
  onChooseAnother,
}: {
  parsed: ParsedImport;
  error: string | null;
  onStart: () => void;
  onChooseAnother: () => void;
}) {
  const { t } = useTranslation();
  const count = parsed.rows.length;
  const shelves = { read: 0, reading: 0, want_to_read: 0, dnf: 0 };
  for (const row of parsed.rows) shelves[row.shelf] += 1;
  return (
    <View style={styles.gap}>
      <AppText variant="title" accessibilityRole="header">
        {t('import.previewTitle', { source: t(`import.source.${parsed.source}`) })}
      </AppText>
      <AppText variant="bodyStrong">
        {t('import.previewBooks', { count, formatted: formatNumber(count) })}
      </AppText>
      <AppText color="fadedInk">
        {t('import.previewShelves', {
          read: formatNumber(shelves.read),
          reading: formatNumber(shelves.reading),
          want: formatNumber(shelves.want_to_read),
          dnf: formatNumber(shelves.dnf),
        })}
      </AppText>
      {parsed.skipped > 0 ? (
        <AppText color="fadedInk">
          {t('import.previewSkipped', {
            count: parsed.skipped,
            formatted: formatNumber(parsed.skipped),
          })}
        </AppText>
      ) : null}
      {parsed.longReviews > 0 ? (
        <AppText color="fadedInk">
          {t('import.longReviews', {
            count: parsed.longReviews,
            formatted: formatNumber(parsed.longReviews),
            max: formatNumber(REVIEW_MAX),
          })}
        </AppText>
      ) : null}
      <AppText color="fadedInk">{t('import.promise')}</AppText>
      <FormMessage message={error} />
      <Button
        label={t('import.start', { count, formatted: formatNumber(count) })}
        onPress={onStart}
      />
      <Button variant="ghost" label={t('import.chooseAnother')} onPress={onChooseAnother} />
    </View>
  );
}

function Progress({
  label,
  done,
  total,
  error,
  note,
}: {
  label: string;
  done: number;
  total: number;
  error: string | null;
  note?: string | null;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const share = total > 0 ? Math.min(1, done / total) : 0;
  return (
    <View style={styles.gap}>
      <AppText variant="heading" accessibilityLiveRegion="polite">
        {label}
      </AppText>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={t('import.progressLabel')}
        accessibilityValue={{ min: 0, max: total, now: done }}
        style={[styles.track, { borderColor: colors.outline }]}
      >
        <View
          style={[styles.fill, { backgroundColor: colors.oxblood, width: `${share * 100}%` }]}
        />
      </View>
      {note ? <AppText color="fadedInk">{note}</AppText> : null}
      <FormMessage message={error} />
      {!error && !note ? (
        <ActivityIndicator color={colors.oxblood} accessibilityElementsHidden />
      ) : null}
      <AppText color="fadedInk">{t('import.keepOpen')}</AppText>
    </View>
  );
}

const COUNT_ORDER = ['imported', 'already_there', 'not_found', 'failed', 'skipped'] as const;

function Finished({
  importId,
  progress,
  error,
}: {
  importId: string;
  progress: ImportProgress;
  error: string | null;
}) {
  const { t } = useTranslation();
  const { unranked } = useUnrankedReads();
  const title = progress.status === 'done' ? t('import.finishedTitle') : t('import.stoppedTitle');
  const next = unranked[0];
  return (
    <View style={styles.gap}>
      <Announce message={title} />
      <AppText variant="title" accessibilityRole="header">
        {title}
      </AppText>
      <FormMessage message={error} />
      {COUNT_ORDER.filter((key) => progress.counts[key] > 0).map((key) => (
        <AppText key={key}>
          {t(`import.counts.${key}`, {
            count: progress.counts[key],
            formatted: formatNumber(progress.counts[key]),
          })}
        </AppText>
      ))}
      {next ? (
        <Button
          label={t('import.rankImported')}
          onPress={() => router.push({ pathname: '/rank', params: { workId: next.id } })}
        />
      ) : null}
      <Problems importId={importId} />
      <Button variant="ghost" label={t('common.done')} onPress={() => router.back()} />
    </View>
  );
}

// Rows we couldn't place, each with a search for it.
function Problems({ importId }: { importId: string }) {
  const { t } = useTranslation();
  const colors = useColors();
  const problems = useImportProblems(importId);
  if (problems.isError && problems.data === undefined) {
    return <LoadError error={problems.error} onRetry={() => void problems.refetch()} />;
  }
  const list = problems.data ?? [];
  if (list.length === 0) return null;
  return (
    <View style={styles.gap}>
      <AppText variant="heading" accessibilityRole="header">
        {t('import.problemsTitle', { count: list.length, formatted: formatNumber(list.length) })}
      </AppText>
      <AppText color="fadedInk">{t('import.problemsBody')}</AppText>
      {list.map((item) => (
        <View key={item.position} style={[styles.problem, { borderColor: colors.rule }]}>
          <View style={styles.flex}>
            <AppText variant="bodyStrong" numberOfLines={2}>
              {item.title}
            </AppText>
            {item.author ? (
              <AppText variant="caption" color="fadedInk" numberOfLines={1}>
                {item.author}
              </AppText>
            ) : null}
          </View>
          <Button
            variant="secondary"
            label={t('import.find')}
            accessibilityLabel={t('import.findLabel', { title: item.title })}
            onPress={() =>
              router.push({
                pathname: '/search',
                params: { q: [cleanTitle(item.title), item.author].filter(Boolean).join(' ') },
              })
            }
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: space.md },
  flex: { flex: 1 },
  card: { gap: space.md, padding: space.lg, borderWidth: 1, borderRadius: radius.md },
  track: { height: 12, borderWidth: 1, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: '100%' },
  problem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingBottom: space.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
