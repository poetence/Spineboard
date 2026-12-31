// POST /functions/v1/set-cover
// Body: { workId, editionId } (editionId null: the book's default cover).
// Returns { shelf }. The book must be on one of the caller's shelves.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { asWriter } from '../_shared/db.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { setCoverSchema } from '../_shared/schemas/library.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const { workId, editionId } = await parseBody(req, setCoverSchema);
      const [row] = await asWriter(
        ctx.jwtClaims!,
        (tx) => tx`select (api.set_cover(${workId}, ${editionId})).*`,
      );
      return json({ shelf: row });
    })),
};
