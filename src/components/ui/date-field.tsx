// A date field with an inline month calendar. Plain JS (no native date picker), so it looks
// and behaves the same on web, iOS and Android, follows the app's language and works in RTL.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { I18nManager, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import i18n from '@/i18n';
import { formatDate } from '@/i18n/format';
import {
  addMonths,
  compareMonths,
  dateFromIso,
  type IsoDate,
  monthGrid,
  monthOf,
  todayIso,
  weekStartFor,
} from '@/lib/dates';
import { radius, space, useColors } from '@/theme';

import { AppText } from './app-text';

// The least a half-width field needs for its label and date, at the default text size.
const HALF_WIDTH = 145;

type Props = {
  label: string;
  value: IsoDate | null;
  onChange: (value: IsoDate | null) => void;
  min?: IsoDate | null;
  max?: IsoDate;
  clearable?: boolean;
  error?: string | null;
  // Shares its row with another field while both fit (large text stacks them), and takes the whole
  // row while its calendar is open.
  half?: boolean;
};

export function DateField({
  label,
  value,
  onChange,
  min,
  max,
  clearable = true,
  error,
  half = false,
}: Props) {
  const { t } = useTranslation();
  const colors = useColors();
  const { fontScale } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const display = value ? formatDate(dateFromIso(value), { dateStyle: 'medium' }) : t('dates.none');

  return (
    <View
      style={[
        styles.field,
        half && (open ? styles.whole : [styles.half, { flexBasis: HALF_WIDTH * fontScale }]),
      ]}
    >
      <View style={styles.row}>
        <AppText variant="label" style={styles.flex}>
          {label}
        </AppText>
        {clearable && value ? (
          <Pressable
            onPress={() => onChange(null)}
            accessibilityRole="button"
            accessibilityLabel={t('dates.clearLabel', { label })}
            hitSlop={8}
          >
            <AppText variant="label" color="accent">
              {t('dates.clear')}
            </AppText>
          </Pressable>
        ) : null}
      </View>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${display}`}
        accessibilityState={{ expanded: open }}
        style={[
          styles.button,
          {
            backgroundColor: colors.surface,
            borderColor: error ? colors.danger : colors.outline,
          },
        ]}
      >
        <AppText color={value ? 'ink' : 'mutedInk'}>{display}</AppText>
      </Pressable>
      {error ? (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      {open ? (
        <Calendar
          value={value}
          min={min ?? null}
          max={max ?? todayIso()}
          onPick={(iso) => {
            onChange(iso);
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

function Calendar({
  value,
  min,
  max,
  onPick,
}: {
  value: IsoDate | null;
  min: IsoDate | null;
  max: IsoDate;
  onPick: (iso: IsoDate) => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const [month, setMonth] = useState(() => monthOf(value ?? max));
  const weekStart = weekStartFor(i18n.language);
  const weeks = useMemo(() => monthGrid(month, weekStart), [month, weekStart]);
  const today = todayIso();
  const maxMonth = monthOf(max);
  const minMonth = min ? monthOf(min) : null;
  const canNext = compareMonths(month, maxMonth) < 0;
  const canPrev = !minMonth || compareMonths(month, minMonth) > 0;

  const weekdayNames = useMemo(() => {
    // 2023-01-01 was a Sunday.
    return Array.from({ length: 7 }, (_, i) =>
      formatDate(new Date(2023, 0, 1 + ((i + weekStart) % 7)), { weekday: 'narrow' }),
    );
  }, [weekStart]);

  const monthLabel = formatDate(new Date(month.year, month.month0, 1), {
    month: 'long',
    year: 'numeric',
  });

  return (
    <View style={[styles.calendar, { borderColor: colors.rule, backgroundColor: colors.surface }]}>
      <View style={styles.header}>
        <NavButton
          label={t('dates.previousMonth')}
          glyph="‹"
          disabled={!canPrev}
          onPress={() => setMonth((m) => addMonths(m, -1))}
        />
        <AppText variant="bodyStrong" accessibilityRole="header" accessibilityLiveRegion="polite">
          {monthLabel}
        </AppText>
        <NavButton
          label={t('dates.nextMonth')}
          glyph="›"
          disabled={!canNext}
          onPress={() => setMonth((m) => addMonths(m, 1))}
        />
      </View>
      <View style={styles.week} importantForAccessibility="no-hide-descendants">
        {weekdayNames.map((name, i) => (
          <AppText key={i} variant="caption" color="mutedInk" style={styles.cellText}>
            {name}
          </AppText>
        ))}
      </View>
      {weeks.map((week, w) => (
        <View key={w} style={styles.week}>
          {week.map((iso, d) => {
            if (!iso) return <View key={d} style={styles.cell} />;
            const disabled = iso > max || (min !== null && iso < min);
            const selected = iso === value;
            return (
              <Pressable
                key={iso}
                disabled={disabled}
                onPress={() => onPick(iso)}
                accessibilityRole="button"
                accessibilityLabel={formatDate(dateFromIso(iso), { dateStyle: 'full' })}
                accessibilityState={{ selected, disabled }}
                style={styles.cell}
              >
                <View
                  style={[
                    styles.day,
                    selected && { backgroundColor: colors.accent },
                    !selected && iso === today && { borderColor: colors.accent, borderWidth: 1 },
                  ]}
                >
                  <AppText
                    variant="label"
                    color={selected ? 'onAccent' : disabled ? 'rule' : 'ink'}
                    style={styles.dayText}
                    // Grows with the text size up to where two digits still fit the day's circle.
                    maxFontSizeMultiplier={1.5}
                  >
                    {Number(iso.slice(8))}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function NavButton({
  label,
  glyph,
  disabled,
  onPress,
}: {
  label: string;
  glyph: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={8}
      style={styles.nav}
    >
      <AppText
        variant="heading"
        color={disabled ? 'rule' : 'ink'}
        style={I18nManager.isRTL ? styles.mirror : undefined}
      >
        {glyph}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.xs },
  half: { flexGrow: 1, maxWidth: '100%' },
  whole: { flexBasis: '100%' },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  flex: { flex: 1 },
  button: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    justifyContent: 'center',
  },
  calendar: { borderWidth: 1, borderRadius: radius.md, padding: space.sm, gap: space.xxs },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: space.xs,
  },
  nav: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  // "Previous" points against the reading direction, so flip the arrows in RTL.
  mirror: { transform: [{ scaleX: -1 }] },
  week: { flexDirection: 'row' },
  cell: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  // A fixed circle, so the selected and today marks stay round however wide the cell is.
  day: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cellText: { textAlign: 'center', flex: 1 },
  dayText: { textAlign: 'center' },
});
