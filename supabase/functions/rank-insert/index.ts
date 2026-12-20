// POST /functions/v1/rank-insert
// Body: { workId, bucket, position, expectedVersion, comparisons: [{ opponentWorkId, outcome }] }.
// Ranks (or re-ranks) a read book where the caller's answers put it. Returns { version }.
// 409 ranking_conflict when the list changed since expectedVersion: reload and replay.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { asWriter } from '../_shared/db.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { rankInsertSchema } from '../_shared/schemas/ranking.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const r = await parseBody(req, rankInsertSchema);
      const comparisons = r.comparisons.map((c) => ({
        opponent_work_id: c.opponentWorkId,
        outcome: c.outcome,
      }));
      const [row] = await asWriter(ctx.jwtClaims!, (tx) =>
        tx`select api.rank_insert(
          ${r.workId}::uuid,
          ${r.bucket}::public.rank_bucket,
          ${r.position}::integer,
          ${r.expectedVersion}::bigint,
          ${tx.json(comparisons)}::jsonb
        ) as version`);
      return json({ version: Number(row.version) });
    })),
};
