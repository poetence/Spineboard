// POST /functions/v1/update-profile
// Body: a partial profile patch (see _shared/schemas/profile.ts). Returns { profile }.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { asWriter, type JSONValue } from '../_shared/db.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { updateProfileSchema } from '../_shared/schemas/profile.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const patch = await parseBody(req, updateProfileSchema);
      const [profile] = await asWriter(
        ctx.jwtClaims!,
        (tx) => tx`select * from api.update_profile(${tx.json(patch as JSONValue)})`,
      );
      return json({ profile });
    })),
};
