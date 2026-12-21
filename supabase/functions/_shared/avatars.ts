// Profile photo storage, shared by the avatar and delete-account functions.
import type { SupabaseClient } from '@supabase/supabase-js';

export const AVATAR_BUCKET = 'avatars';

// Deletes a person's photos except `keep` (a path in their folder). Best effort: a leftover
// file is harmless (nothing links to it), so failures are logged, not raised.
export async function removeAvatars(
  admin: SupabaseClient,
  userId: string,
  keep: string | null = null,
): Promise<void> {
  const bucket = admin.storage.from(AVATAR_BUCKET);
  const { data, error } = await bucket.list(userId, { limit: 100 });
  if (error) {
    console.error('avatar cleanup: list failed', error);
    return;
  }
  const stale = (data ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== keep);
  if (stale.length === 0) return;
  const { error: removeError } = await bucket.remove(stale);
  if (removeError) console.error('avatar cleanup: remove failed', removeError);
}
