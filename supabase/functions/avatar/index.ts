// POST /functions/v1/avatar
// Body: { action: 'prepare' } → { path, token }: a signed upload URL for a new photo, at a path
//   this function chooses (`<user id>/<random uuid>.jpg` in the public `avatars` bucket).
// Body: { action: 'set', path } → { profile }: checks the uploaded file (in your folder, a JPEG
//   within the size limit), records it on your profile and deletes your older photos.
// Body: { action: 'remove' } → { profile }: no photo, and your photos are deleted.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { asWriter, type JSONValue } from '../_shared/db.ts';
import { AppError, handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { AVATAR_MAX_BYTES, avatarSchema } from '../_shared/schemas/profile.ts';
import { AVATAR_BUCKET, removeAvatars } from '../_shared/avatars.ts';

const FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$/;

// Every JPEG starts with an SOI marker followed by another marker.
function isJpeg(bytes: Uint8Array): boolean {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const input = await parseBody(req, avatarSchema);
      const userId = ctx.userClaims?.id;
      if (!userId) throw new AppError('unauthenticated');
      const bucket = ctx.supabaseAdmin.storage.from(AVATAR_BUCKET);

      if (input.action === 'prepare') {
        const path = `${userId}/${crypto.randomUUID()}.jpg`;
        const { data, error } = await bucket.createSignedUploadUrl(path);
        if (error || !data) {
          console.error('avatar prepare failed', error);
          throw new AppError('internal');
        }
        return json({ path, token: data.token });
      }

      let path: string | null = null;
      if (input.action === 'set') {
        const [folder, file, ...rest] = input.path.split('/');
        if (folder !== userId || !file || rest.length > 0 || !FILE_NAME.test(file)) {
          throw new AppError('avatar_invalid');
        }
        const { data, error } = await bucket.download(input.path);
        if (error || !data) throw new AppError('avatar_invalid');
        const bytes = new Uint8Array(await data.arrayBuffer());
        if (bytes.length === 0 || bytes.length > AVATAR_MAX_BYTES || !isJpeg(bytes)) {
          await bucket.remove([input.path]);
          throw new AppError('avatar_invalid');
        }
        path = input.path;
      }

      const [profile] = await asWriter(
        ctx.jwtClaims!,
        (tx) =>
          tx`select * from api.update_profile(${tx.json({ avatar_path: path } as JSONValue)})`,
      );
      // Only once the profile points at the new photo (or none): older uploads, including ones
      // prepared but never used, go.
      await removeAvatars(ctx.supabaseAdmin, userId, path);
      return json({ profile });
    })),
};
