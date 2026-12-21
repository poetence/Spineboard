// Sorting a person's uploads for cleanup (pure; no stack needed).
import { assertEquals } from '@std/assert';
import { AVATAR_PENDING_MS, sortUploads } from '../_shared/avatars.ts';

Deno.test('uploads other than the photo in use are pending, then stale', () => {
  const now = 1_000_000_000;
  const files = [
    { path: 'u/current.jpg', uploadedAt: now - 2 * AVATAR_PENDING_MS },
    { path: 'u/fresh.jpg', uploadedAt: now - 1000 },
    { path: 'u/edge.jpg', uploadedAt: now - AVATAR_PENDING_MS },
    { path: 'u/old.jpg', uploadedAt: now - AVATAR_PENDING_MS - 1 },
    { path: 'u/unknown.jpg', uploadedAt: 0 },
  ];
  assertEquals(sortUploads(files, 'u/current.jpg', now), {
    pending: ['u/fresh.jpg', 'u/edge.jpg'],
    stale: ['u/old.jpg', 'u/unknown.jpg'],
  });
  assertEquals(sortUploads(files, null, now).stale[0], 'u/current.jpg', 'no photo in use');
});
