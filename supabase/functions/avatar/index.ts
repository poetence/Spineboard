// POST /functions/v1/avatar
// Body: { action: 'prepare', format?: 'jpeg' | 'webp' } → { path, token }: a signed upload URL
//   for a new photo, at a path this function chooses (`<user id>/<random uuid>.jpg|.webp` in the
//   public `avatars` bucket). Refused (rate_limited) while you have AVATAR_MAX_PENDING uploads
//   that haven't been set.
// Body: { action: 'set', path } → { profile }: checks the uploaded file (in your folder, a JPEG
//   or WebP matching its name, within the size limit), records it on your profile and deletes
//   your previous photo and any stale uploads.
// Body: { action: 'remove' } → { profile }: no photo, and your files are deleted.
import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { asWriter, type JSONValue } from '../_shared/db.ts';
import { AppError, handle, json, parseBody, requirePost } from '../_shared/http.ts';
import { AVATAR_MAX_BYTES, avatarSchema } from '../_shared/schemas/profile.ts';
import {
  AVATAR_BUCKET,
  AVATAR_MAX_PENDING,
  listAvatars,
  removeAllAvatars,
  removeAvatarFiles,
  sortUploads,
} from '../_shared/avatars.ts';

const FILE_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|webp)$/;

// Every JPEG starts with an SOI marker followed by another marker.
function isJpeg(bytes: Uint8Array): boolean {
  return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
}

// A WebP file is a RIFF container of type WEBP.
function isWebp(bytes: Uint8Array): boolean {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  return ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
}

async function currentPhoto(admin: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await admin
    .from('profiles')
    .select('avatar_path')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    console.error('avatar: profile read failed', error);
    throw new AppError('internal');
  }
  return data?.avatar_path ?? null;
}

export default {
  fetch: withSupabase({ auth: 'user' }, (req, ctx) =>
    handle(async () => {
      requirePost(req);
      const input = await parseBody(req, avatarSchema);
      const userId = ctx.userClaims?.id;
      if (!userId) throw new AppError('unauthenticated');
      const admin = ctx.supabaseAdmin;
      const bucket = admin.storage.from(AVATAR_BUCKET);

      if (input.action === 'prepare') {
        const files = await listAvatars(admin, userId);
        if (!files) throw new AppError('internal');
        const { pending, stale } = sortUploads(files, await currentPhoto(admin, userId));
        await removeAvatarFiles(admin, stale);
        if (pending.length >= AVATAR_MAX_PENDING) throw new AppError('rate_limited');

        const extension = input.format === 'webp' ? 'webp' : 'jpg';
        const path = `${userId}/${crypto.randomUUID()}.${extension}`;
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
        const matches = file.endsWith('.webp') ? isWebp(bytes) : isJpeg(bytes);
        if (bytes.length === 0 || bytes.length > AVATAR_MAX_BYTES || !matches) {
          await bucket.remove([input.path]);
          throw new AppError('avatar_invalid');
        }
        path = input.path;
      }

      const { previous, profile } = await asWriter(ctx.jwtClaims!, async (tx) => {
        const [before] = await tx`select avatar_path from public.profiles where id = private.uid()`;
        const [after] = await tx`select * from api.update_profile(${
          tx.json({ avatar_path: path } as JSONValue)
        })`;
        return { previous: (before?.avatar_path as string | null) ?? null, profile: after };
      });

      // Only once the profile points at the new photo (or none). Removing deletes everything;
      // setting deletes the previous photo and stale uploads, but not another device's upload
      // that is still on its way to being set.
      if (input.action === 'remove') {
        await removeAllAvatars(admin, userId);
      } else {
        const files = await listAvatars(admin, userId);
        const { stale } = sortUploads(files ?? [], path);
        const old = previous && previous !== path ? [previous] : [];
        await removeAvatarFiles(admin, [...new Set([...old, ...stale])]);
      }
      return json({ profile });
    })),
};
