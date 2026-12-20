// POST /functions/v1/follow
// Body: { userId, action }: follow/unfollow someone, accept/decline their request to follow
// me, or remove them as a follower. Returns { status } of the follow the action is about.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { asWriter } from '../_shared/db.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { followSchema } from '../_shared/schemas/social.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const { userId, action } = await parseBody(req, followSchema);
      const [row] = await asWriter(ctx.jwtClaims!, (tx) => {
        switch (action) {
          case 'follow':
            return tx`select api.follow(${userId}::uuid) as status`;
          case 'unfollow':
            return tx`select api.unfollow(${userId}::uuid) as status`;
          case 'accept':
            return tx`select api.respond_to_follow_request(${userId}::uuid, true) as status`;
          case 'decline':
            return tx`select api.respond_to_follow_request(${userId}::uuid, false) as status`;
          case 'remove':
            return tx`select api.remove_follower(${userId}::uuid) as status`;
        }
      });
      return json({ status: row.status });
    })),
};
