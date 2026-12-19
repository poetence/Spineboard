import type { UpdateProfileInput } from '@shared/schemas/profile';

import type { Profile } from './queries';

// Only send fields that changed; empty text clears the field.
export function profilePatch(
  profile: Profile,
  form: { username: string; displayName: string; bio: string },
): UpdateProfileInput {
  const patch: UpdateProfileInput = {};
  if (form.username !== profile.username) patch.username = form.username;
  const displayName = form.displayName.trim() || null;
  if (displayName !== profile.display_name) patch.display_name = displayName;
  const bio = form.bio.trim() || null;
  if (bio !== profile.bio) patch.bio = bio;
  return patch;
}
