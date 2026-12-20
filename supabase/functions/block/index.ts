// POST /functions/v1/block
// Body: { action: 'block' | 'unblock', userId } → { blocked }, or { action: 'list' } →
// { accounts } (the caller's blocked accounts; RLS hides their profiles, so this is the only
// way to name them).
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { asWriter } from '../_shared/db.ts';
import { handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { type BlockedAccount, blockSchema } from '../_shared/schemas/social.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const input = await parseBody(req, blockSchema);
      if (input.action === 'list') {
        const rows = await asWriter(
          ctx.jwtClaims!,
          (tx) =>
            tx`select user_id, username, display_name, blocked_at from api.blocked_accounts()`,
        );
        const accounts: BlockedAccount[] = rows.map((r) => ({
          userId: r.user_id,
          username: r.username,
          displayName: r.display_name,
          blockedAt: new Date(r.blocked_at).toISOString(),
        }));
        return json({ accounts });
      }
      const blocked = input.action === 'block';
      const [row] = await asWriter(
        ctx.jwtClaims!,
        (tx) => tx`select api.set_block(${input.userId}::uuid, ${blocked}) as blocked`,
      );
      return json({ blocked: row.blocked });
    })),
};
