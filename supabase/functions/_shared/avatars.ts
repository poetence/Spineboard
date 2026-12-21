// Profile photo storage, shared by the avatar and delete-account functions.
import type { SupabaseClient } from '@supabase/supabase-js';

export const AVATAR_BUCKET = 'avatars';

// An upload that hasn't become anyone's photo is "pending" for this long after it lands, then
// "stale". The app uploads and sets within seconds; the margin keeps a photo that another of
// your devices is about to set from being deleted under it.
export const AVATAR_PENDING_MS = 10 * 60 * 1000;
// Pending uploads a person may have at once: prepare refuses more, so nobody can use the public
// bucket to host files that never become a photo.
export const AVATAR_MAX_PENDING = 3;

const PAGE = 100;

export type StoredAvatar = { path: string; uploadedAt: number };

// Every file in a person's folder, or null if Storage can't list it.
export async function listAvatars(
  admin: SupabaseClient,
  userId: string,
): Promise<StoredAvatar[] | null> {
  const bucket = admin.storage.from(AVATAR_BUCKET);
  const files: StoredAvatar[] = [];
  for (let offset = 0;; offset += PAGE) {
    const { data, error } = await bucket.list(userId, {
      limit: PAGE,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    });
    if (error) {
      console.error('avatar list failed', error);
      return null;
    }
    for (const file of data ?? []) {
      // A missing time counts as long ago: the file is stale.
      files.push({
        path: `${userId}/${file.name}`,
        uploadedAt: Date.parse(file.created_at ?? '') || 0,
      });
    }
    if (!data || data.length < PAGE) return files;
  }
}

// Uploads that aren't `current` (the photo in use), split by age.
export function sortUploads(
  files: StoredAvatar[],
  current: string | null,
  now: number = Date.now(),
): { pending: string[]; stale: string[] } {
  const pending: string[] = [];
  const stale: string[] = [];
  for (const file of files) {
    if (file.path === current) continue;
    (now - file.uploadedAt > AVATAR_PENDING_MS ? stale : pending).push(file.path);
  }
  return { pending, stale };
}

// Best effort: a leftover file is harmless (nothing links to it, and the next prepare or set
// cleans it up), so failures are logged, not raised.
export async function removeAvatarFiles(admin: SupabaseClient, paths: string[]): Promise<void> {
  const bucket = admin.storage.from(AVATAR_BUCKET);
  for (let i = 0; i < paths.length; i += PAGE) {
    const { error } = await bucket.remove(paths.slice(i, i + PAGE));
    if (error) console.error('avatar cleanup failed', error);
  }
}

// All of a person's files: their photo removed, or their account deleted.
export async function removeAllAvatars(admin: SupabaseClient, userId: string): Promise<void> {
  const files = await listAvatars(admin, userId);
  if (files) await removeAvatarFiles(admin, files.map((f) => f.path));
}
