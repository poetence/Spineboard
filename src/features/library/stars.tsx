import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type GestureResponderEvent, I18nManager, StyleSheet, Text, View } from 'react-native';

import { formatNumber } from '@/i18n/format';
import { haptics } from '@/lib/haptics';
import { useColors } from '@/theme';

import {
  type RatingGesture,
  ratingFromPosition,
  ratingGesture,
  starFill,
  stepRating,
} from './rating';

const STAR = '★';

function Star({
  fill,
  size,
  on,
  off,
}: {
  fill: 0 | 0.5 | 1;
  size: number;
  on: string;
  off: string;
}) {
  return (
    <View style={{ width: size, height: size * 1.15 }}>
      <Text
        allowFontScaling={false}
        selectable={false}
        style={[styles.glyph, { fontSize: size, color: off }]}
      >
        {STAR}
      </Text>
      {fill > 0 ? (
        // Clip from the start edge so half stars fill the right way in RTL too.
        <View style={[styles.clip, { width: fill === 1 ? size : size / 2 }]}>
          <Text
            allowFontScaling={false}
            selectable={false}
            style={[styles.glyph, { fontSize: size, color: on }]}
          >
            {STAR}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function formatRating(rating: number): string {
  return formatNumber(rating, { minimumFractionDigits: 0, maximumFractionDigits: 1 });
}

// Read-only stars, e.g. in the diary.
export function StarDisplay({ rating, size = 16 }: { rating: number | null; size?: number }) {
  const { t } = useTranslation();
  const colors = useColors();
  if (rating === null) return null;
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="text"
      accessibilityLabel={t('library.ratingValue', { rating: formatRating(rating) })}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <Star key={i} fill={starFill(rating, i)} size={size} on={colors.accent} off={colors.rule} />
      ))}
    </View>
  );
}

// On web, responder events carry the type of the DOM event behind them.
function domType(e: GestureResponderEvent): string | undefined {
  return (e.nativeEvent as { type?: string }).type;
}
// What a long press or a text selection sends. Unlike a scroll, they don't end a rating.
const KEEP_TOUCH = new Set(['contextmenu', 'select', 'selectionchange']);

type InputProps = {
  value: number | null;
  onChange: (value: number | null) => void;
  size?: number;
};

// Tap or drag across the stars to rate in half stars; tap the current rating to clear it. A touch
// that moves up or down is a scroll that happened to start here, and never rates.
// Screen readers get an adjustable control (swipe up/down by half a star).
//
// It claims a touch only when it lands: also asking on every move would take a scroll back from the
// page halfway through, as a fresh tap.
//
// Uses the responder system directly rather than Pressable: on web, Pressable's onPress comes
// from the DOM click event, which has no locationX. Responder events carry it on every platform.
export function StarRatingInput({ value, onChange, size = 36 }: InputProps) {
  const { t } = useTranslation();
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const start = useRef({ x: 0, y: 0, mouse: false });
  // Decided once per touch, when it has moved far enough to tell.
  const gesture = useRef<RatingGesture>('tap');
  const rtl = I18nManager.isRTL;

  // A selection tick for each half-star step, not for every pixel of a drag.
  const change = (next: number | null) => {
    if (next !== value) haptics.select();
    onChange(next);
  };

  const at = (e: GestureResponderEvent) => {
    const x = e.nativeEvent.locationX;
    return Number.isFinite(x) ? ratingFromPosition(x, width, rtl) : null;
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t('library.rating')}
      accessibilityValue={{
        text:
          value === null
            ? t('library.noRating')
            : t('library.ratingValue', { rating: formatRating(value) }),
      }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) =>
        change(stepRating(value, e.nativeEvent.actionName === 'increment' ? 1 : -1))
      }
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      // Let a parent ScrollView take over, unless this is a drag across the stars.
      onResponderTerminationRequest={(e) =>
        gesture.current !== 'drag' && !KEEP_TOUCH.has(domType(e) ?? '')
      }
      onResponderGrant={(e) => {
        const { pageX, pageY } = e.nativeEvent;
        start.current = { x: pageX, y: pageY, mouse: domType(e) === 'mousedown' };
        gesture.current = 'tap';
      }}
      onResponderMove={(e) => {
        if (gesture.current === 'tap') {
          const { pageX, pageY } = e.nativeEvent;
          const { x, y, mouse } = start.current;
          const dx = pageX - x;
          const dy = pageY - y;
          // Dragging a mouse never scrolls, so moving it any way is a drag.
          gesture.current = mouse ? ratingGesture(Math.hypot(dx, dy), 0) : ratingGesture(dx, dy);
        }
        if (gesture.current !== 'drag') return;
        const next = at(e);
        if (next !== null && next !== value) change(next);
      }}
      onResponderRelease={(e) => {
        if (gesture.current === 'scroll') return;
        const next = at(e);
        if (next === null) return;
        // A tap on the current rating clears it; the end of a drag never does.
        change(gesture.current === 'tap' && next === value ? null : next);
      }}
      style={[styles.row, styles.input]}
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} pointerEvents="none">
          {/* Empty stars are the control's only outline here, so they get the 3:1 outline color. */}
          <Star fill={starFill(value, i)} size={size} on={colors.accent} off={colors.outline} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignSelf: 'flex-start' },
  input: { gap: 4, paddingVertical: 4 },
  glyph: { lineHeight: undefined, includeFontPadding: false },
  clip: { position: 'absolute', top: 0, start: 0, bottom: 0, overflow: 'hidden' },
});
