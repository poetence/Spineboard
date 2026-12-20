// Ranking input schemas, shared by the Edge Functions (authoritative) and the app.
// The database re-runs the insertion search over the stored list (api.rank_insert), so these
// only check shape and bounds.
import { z } from 'zod';

export const RANK_BUCKETS = ['loved', 'fine', 'disliked'] as const;
export const COMPARISON_OUTCOMES = ['subject_better', 'opponent_better', 'too_close'] as const;

// ⌈log₂(n + 1)⌉ comparisons place a book among n; 32 covers any list we'll ever see.
export const MAX_COMPARISONS = 32;

export const rankBucketSchema = z.enum(RANK_BUCKETS);

const version = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);

export const rankInsertSchema = z.strictObject({
  workId: z.uuid(),
  bucket: rankBucketSchema,
  position: z.number().int().min(0).max(1_000_000),
  expectedVersion: version,
  comparisons: z
    .array(
      z.strictObject({
        opponentWorkId: z.uuid(),
        outcome: z.enum(COMPARISON_OUTCOMES),
      }),
    )
    .max(MAX_COMPARISONS),
});

export const rankRemoveSchema = z.strictObject({
  workId: z.uuid(),
  expectedVersion: version,
});

export type RankBucket = z.infer<typeof rankBucketSchema>;
export type RankInsertInput = z.input<typeof rankInsertSchema>;
export type RankRemoveInput = z.input<typeof rankRemoveSchema>;
