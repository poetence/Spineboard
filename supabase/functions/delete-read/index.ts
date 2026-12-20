// POST /functions/v1/delete-read
// Body: { readId }. Deletes one of the caller's reads; the shelf is left as it is.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { asWriter } from '../_shared/db.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { deleteReadSchema } from '../_shared/schemas/library.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const { readId } = await parseBody(req, deleteReadSchema);
      await asWriter(ctx.jwtClaims!, (tx) => tx`select api.delete_read(${readId}::uuid)`);
      return json({ ok: true });
    })),
};
