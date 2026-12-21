// POST /functions/v1/delete-account
// Body: { "confirm": true }. Deletes the caller's profile photos (storage files don't cascade),
// then their auth user; every row they own cascades.
// Required by App Store guideline 5.1.1(v): account deletion must be available in the app.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { removeAllAvatars } from '../_shared/avatars.ts';
import { AppError, handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { deleteAccountSchema } from '../_shared/schemas/profile.ts';

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      await parseBody(req, deleteAccountSchema);
      const userId = ctx.userClaims?.id;
      if (!userId) throw new AppError('unauthenticated');

      await removeAllAvatars(ctx.supabaseAdmin, userId);
      const { error } = await ctx.supabaseAdmin.auth.admin.deleteUser(userId);
      if (error) {
        console.error('delete-account failed', error);
        throw new AppError('internal');
      }
      return json({ deleted: true });
    })),
};
