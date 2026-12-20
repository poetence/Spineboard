// Ranking constants (docs/PLAN.md §4).

// Numeric scores stay hidden until a user has ranked this many books.
export const SCORE_VISIBILITY_THRESHOLD = 5;

// Best first. The overall list is loved → fine → disliked, each in its own order.
export const BUCKETS = ['loved', 'fine', 'disliked'] as const;
export type Bucket = (typeof BUCKETS)[number];

// Each bucket's score band, in tenths of a point (so 7.0–10.0 is 70–100). Integer tenths keep
// the TypeScript and SQL versions of the score exactly equal (no float rounding drift).
export const SCORE_BANDS_TENTHS: Record<Bucket, { lo: number; hi: number }> = {
  loved: { lo: 70, hi: 100 },
  fine: { lo: 40, hi: 69 },
  disliked: { lo: 0, hi: 39 },
};
