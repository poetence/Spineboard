import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { formatNumber } from '@/i18n/format';
import { radius, space, useColors } from '@/theme';

const CHART_HEIGHT = 72;
const MAX_BAR_WIDTH = 24;
// The score bands, as runs of bins (0–3, 4–6, 7–10): named under the axis, so the band is read
// from position and text; the bars' color only repeats it.
const BANDS = [
  { key: 'disliked', bins: 4 },
  { key: 'fine', bins: 3 },
  { key: 'loved', bins: 4 },
] as const;

const bandOf = (bin: number) => (bin < 4 ? 'disliked' : bin < 7 ? 'fine' : 'loved');

// Scores in whole-point bins: 0–0.9 … 9–9.9, then 10. Bars wear their band's color. Tap a bar
// for its exact count (it gets an outline); each bar also has a full accessible label.
export function ScoreHistogram({ bins }: { bins: number[] }) {
  const { t } = useTranslation();
  const colors = useColors();
  const max = Math.max(1, ...bins);
  const peak = bins.indexOf(Math.max(...bins));
  const [selected, setSelected] = useState<number | null>(null);
  const shown = selected ?? peak;

  const range = (bin: number) =>
    bin === 10
      ? formatNumber(10)
      : t('social.stats.binRange', {
          from: formatNumber(bin),
          to: formatNumber(bin + 0.9, { minimumFractionDigits: 1 }),
        });
  const describe = (bin: number) =>
    t('social.stats.binLabel', {
      range: range(bin),
      count: bins[bin] ?? 0,
      formatted: formatNumber(bins[bin] ?? 0),
    });

  return (
    <View style={styles.container}>
      <AppText variant="caption" color="mutedInk" accessibilityLiveRegion="polite">
        {describe(shown)}
      </AppText>
      <View style={[styles.plot, { borderColor: colors.rule }]}>
        {bins.map((count, bin) => (
          <Pressable
            key={bin}
            style={styles.slot}
            onPress={() => setSelected(bin)}
            accessibilityRole="button"
            accessibilityLabel={describe(bin)}
            accessibilityState={{ selected: bin === shown }}
          >
            {count > 0 ? (
              <View
                style={[
                  styles.bar,
                  {
                    height: Math.max(4, Math.round((count / max) * CHART_HEIGHT)),
                    backgroundColor: colors[bandOf(bin)],
                    borderColor: bin === shown ? colors.ink : 'transparent',
                  },
                ]}
              />
            ) : null}
          </Pressable>
        ))}
      </View>
      <View
        style={styles.bands}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {BANDS.map((band) => (
          <View key={band.key} style={[styles.band, { flex: band.bins, borderColor: colors.rule }]}>
            <AppText
              variant="caption"
              color="mutedInk"
              style={styles.bandText}
              // The bands are as wide as their bars; the line above says the same at full size.
              maxFontSizeMultiplier={2}
            >
              {t(`ranking.buckets.${band.key}`)}
            </AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: space.sm },
  plot: {
    height: CHART_HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  // Each slot is a full-height hit target; the bar inside is at most 24px with air around it.
  slot: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 1,
  },
  bar: {
    borderWidth: 2,
    borderBottomWidth: 0,
    width: '100%',
    maxWidth: MAX_BAR_WIDTH,
    borderTopStartRadius: radius.sm,
    borderTopEndRadius: radius.sm,
  },
  bands: { flexDirection: 'row', gap: 2 },
  band: { borderTopWidth: 2, paddingTop: space.xxs, alignItems: 'center' },
  bandText: { textAlign: 'center' },
});
