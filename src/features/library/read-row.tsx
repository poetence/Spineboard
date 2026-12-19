import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { formatDate } from '@/i18n/format';
import { dateFromIso } from '@/lib/dates';
import { space, useColors } from '@/theme';

import type { Read } from './queries';
import { ReviewText } from './review-text';
import { StarDisplay } from './stars';

export function readDateLine(t: ReturnType<typeof useTranslation>['t'], read: Read): string {
  const fmt = (iso: string) => formatDate(dateFromIso(iso), { dateStyle: 'medium' });
  if (read.status === 'in_progress') {
    return read.started_on
      ? t('library.startedLine', { date: fmt(read.started_on) })
      : t('library.readStatus.in_progress');
  }
  const verb = read.status === 'dnf' ? 'stoppedLine' : 'finishedLine';
  return read.finished_on
    ? t(`library.${verb}`, { date: fmt(read.finished_on) })
    : t(`library.readStatus.${read.status}`);
}

type Props = {
  read: Read;
  // Shown above the dates, e.g. the book title in the diary or a username in reviews.
  title?: string | null;
  onEdit?: () => void;
};

// One read: dates, stars, re-read/DNF markers and the review (spoilers hidden by default).
export function ReadRow({ read, title, onEdit }: Props) {
  const { t } = useTranslation();
  const colors = useColors();
  const rating = read.rating === null ? null : Number(read.rating);
  return (
    <View style={[styles.row, { borderColor: colors.rule }]}>
      <View style={styles.top}>
        <View style={styles.meta}>
          {title ? (
            <AppText variant="bodyStrong" numberOfLines={2}>
              {title}
            </AppText>
          ) : null}
          <AppText variant="caption" color="fadedInk">
            {[readDateLine(t, read), read.is_reread ? t('library.reread') : null]
              .filter(Boolean)
              .join(' · ')}
          </AppText>
          <StarDisplay rating={rating} />
        </View>
        {onEdit ? (
          <Pressable
            onPress={onEdit}
            accessibilityRole="button"
            accessibilityLabel={t('library.editRead')}
            hitSlop={8}
          >
            <AppText variant="label" color="oxblood">
              {t('library.edit')}
            </AppText>
          </Pressable>
        ) : null}
      </View>
      {read.review ? <ReviewText review={read.review} hasSpoilers={read.has_spoilers} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.sm, paddingVertical: space.md, borderTopWidth: StyleSheet.hairlineWidth },
  top: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  meta: { flex: 1, gap: space.xxs },
});
