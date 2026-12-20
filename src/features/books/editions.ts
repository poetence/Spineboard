// Edition list helpers (pure). Open Library dates are free text, so sort by the year in them.
import type { Tables } from '@/lib/database.types';

export type Edition = Tables<'editions'>;

export function editionYear(edition: Pick<Edition, 'published_date'>): number | null {
  const match = edition.published_date?.match(/\b(\d{4})\b/);
  return match ? Number(match[1]) : null;
}

// Newest first; undated editions last; then editions with a cover before those without.
export function sortEditions<T extends Pick<Edition, 'published_date' | 'cover_id' | 'id'>>(
  editions: readonly T[],
): T[] {
  return [...editions].sort((a, b) => {
    const ya = editionYear(a);
    const yb = editionYear(b);
    if (ya !== yb) {
      if (ya === null) return 1;
      if (yb === null) return -1;
      return yb - ya;
    }
    if (Boolean(a.cover_id) !== Boolean(b.cover_id)) return a.cover_id ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}
