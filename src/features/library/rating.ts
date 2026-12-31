// Half-star ratings (0.5–5). Pure helpers for the star input.

export const RATING_MIN = 0.5;
export const RATING_MAX = 5;
export const RATING_STEP = 0.5;

// Where a touch lands on a row of five stars → a half-star rating. In right-to-left layouts the
// first star is on the right, so the touch is mirrored.
export function ratingFromPosition(x: number, width: number, rtl = false): number {
  if (width <= 0) return RATING_MIN;
  const fromStart = rtl ? width - x : x;
  const fraction = Math.min(Math.max(fromStart / width, 0), 1);
  const halves = Math.ceil(fraction * 10);
  return Math.max(RATING_MIN, halves / 2);
}

// How far (in points) a finger moves before a touch stops being a tap.
export const TOUCH_SLOP = 8;

export type RatingGesture = 'tap' | 'drag' | 'scroll';

// What a touch that started on the stars is doing, from how far it has moved. Only sideways
// movement rates; up and down belongs to the page, which scrolls.
export function ratingGesture(dx: number, dy: number): RatingGesture {
  const x = Math.abs(dx);
  const y = Math.abs(dy);
  if (Math.max(x, y) < TOUCH_SLOP) return 'tap';
  return x > y ? 'drag' : 'scroll';
}

// Accessibility increment/decrement. Stepping below the minimum clears the rating.
export function stepRating(value: number | null, delta: 1 | -1): number | null {
  if (value === null) return delta > 0 ? RATING_MIN : null;
  const next = value + delta * RATING_STEP;
  if (next < RATING_MIN) return null;
  return Math.min(RATING_MAX, next);
}

// How much of star i (0-based) is filled for a rating: 0, 0.5 or 1.
export function starFill(rating: number | null, index: number): 0 | 0.5 | 1 {
  if (rating === null) return 0;
  const remaining = rating - index;
  if (remaining >= 1) return 1;
  if (remaining >= 0.5) return 0.5;
  return 0;
}
