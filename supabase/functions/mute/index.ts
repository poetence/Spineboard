// POST /functions/v1/mute
// Body: { userId, muted }. Mutes hide someone from my feed; they can still see and follow me.
// Returns { muted }.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { asWriter } from '../_shared/db.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { muteSchema } from '../_shared/schemas/social.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const { userId, muted } = await parseBody(req, muteSchema);
      const [row] = await asWriter(
        ctx.jwtClaims!,
        (tx) => tx`select api.set_mute(${userId}::uuid, ${muted}) as muted`,
      );
      return json({ muted: row.muted });
    })),
};
