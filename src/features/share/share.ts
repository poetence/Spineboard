import { Platform, Share } from 'react-native';

import { env } from '@/lib/env';

// The public page for one person's take on a book.
export function personBookPath(username: string, workId: string): string {
  return `/u/${encodeURIComponent(username)}/book/${encodeURIComponent(workId)}`;
}

// The public page for one person: their wall, stats and shelves.
export function personPath(username: string): string {
  return `/u/${encodeURIComponent(username)}`;
}

// Absolute URL for a public path: EXPO_PUBLIC_WEB_URL, else (on web) the current origin.
export function publicUrl(path: string, base: string | undefined = env.webUrl): string | null {
  const origin =
    base ??
    (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : null);
  return origin ? `${origin.replace(/\/+$/, '')}${path}` : null;
}

// 'manual': nothing could share or copy it (no share sheet, and no clipboard access, as on any
// plain-http address), so the caller shows the link for the reader to copy.
export type ShareOutcome = 'shared' | 'copied' | 'dismissed' | 'manual';

// The system share sheet. On web without navigator.share (most desktop browsers), the link is
// copied to the clipboard instead.
export async function shareLink(message: string, url: string | null): Promise<ShareOutcome> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator === 'undefined' ? undefined : navigator;
    if (nav?.share) {
      try {
        await nav.share({ text: message, url: url ?? undefined });
        return 'shared';
      } catch {
        return 'dismissed';
      }
    }
    if (!nav?.clipboard?.writeText) return 'manual';
    try {
      await nav.clipboard.writeText(url ? `${message} ${url}` : message);
      return 'copied';
    } catch {
      return 'manual';
    }
  }
  const result = await Share.share(
    Platform.OS === 'ios' && url
      ? { message, url }
      : { message: url ? `${message} ${url}` : message },
  );
  return result.action === Share.dismissedAction ? 'dismissed' : 'shared';
}
