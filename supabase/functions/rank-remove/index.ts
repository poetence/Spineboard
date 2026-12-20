// POST /functions/v1/rank-remove
// Body: { workId, expectedVersion }. Takes a book out of the caller's ranking. Returns { version }.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { asWriter } from '../_shared/db.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { rankRemoveSchema } from '../_shared/schemas/ranking.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const { workId, expectedVersion } = await parseBody(req, rankRemoveSchema);
      const [row] = await asWriter(
        ctx.jwtClaims!,
        (tx) => tx`select api.rank_remove(${workId}::uuid, ${expectedVersion}::bigint) as version`,
      );
      return json({ version: Number(row.version) });
    })),
};
