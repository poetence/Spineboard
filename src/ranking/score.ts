// Rank → displayed 0–10 score (docs/PLAN.md §4.2), and the overall ranked list.
//
// score = lo + (hi − lo) × (size − index) / size, rounded half up to one decimal. Computed in
// integer tenths so it matches private.score_tenths in SQL exactly (a pgTAP test checks both
// against the same cases, generated from this file).
import { BUCKETS, type Bucket, SCORE_BANDS_TENTHS, SCORE_VISIBILITY_THRESHOLD } from './constants';

export function scoreTenths(bucket: Bucket, index: number, size: number): number {
  if (!Number.isInteger(size) || size < 1) throw new RangeError(`bad bucket size ${size}`);
  if (!Number.isInteger(index) || index < 0 || index >= size) {
    throw new RangeError(`index ${index} outside a bucket of ${size}`);
  }
  const { lo, hi } = SCORE_BANDS_TENTHS[bucket];
  const numerator = (hi - lo) * (size - index);
  // round(numerator / size), half up; everything is non-negative.
  return lo + Math.floor((2 * numerator + size) / (2 * size));
}

export function scoreFor(bucket: Bucket, index: number, size: number): number {
  return scoreTenths(bucket, index, size) / 10;
}

export function scoresVisible(rankedCount: number): boolean {
  return rankedCount >= SCORE_VISIBILITY_THRESHOLD;
}

// A star rating suggests a bucket (the user can change it): ≥ 4 loved, 2.5–3.5 fine, ≤ 2
// disliked. No rating, no suggestion.
export function bucketForRating(rating: number | null | undefined): Bucket | null {
  if (rating == null) return null;
  if (rating >= 4) return 'loved';
  if (rating >= 2.5) return 'fine';
  return 'disliked';
}

export type RankingEntry = { workId: string; bucket: Bucket; position: number };

export type RankedEntry<T extends RankingEntry> = T & {
  // 1-based across all buckets.
  overallRank: number;
  // null until the user has ranked enough books for scores to mean something.
  score: number | null;
};

// Orders entries loved → fine → disliked, each by position, with overall rank and score.
export function rankedList<T extends RankingEntry>(entries: readonly T[]): RankedEntry<T>[] {
  const sizes = new Map<Bucket, number>(BUCKETS.map((b) => [b, 0]));
  for (const e of entries) sizes.set(e.bucket, (sizes.get(e.bucket) ?? 0) + 1);
  const visible = scoresVisible(entries.length);
  return [...entries]
    .sort(
      (a, b) => BUCKETS.indexOf(a.bucket) - BUCKETS.indexOf(b.bucket) || a.position - b.position,
    )
    .map((entry, i) => ({
      ...entry,
      overallRank: i + 1,
      score: visible ? scoreFor(entry.bucket, entry.position, sizes.get(entry.bucket) ?? 1) : null,
    }));
}
