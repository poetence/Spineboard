// Cover art helpers. Covers are hotlinked from Open Library (docs/PLAN.md §2.3) and cached on
// disk by expo-image. When there's no cover, or it fails to load, we draw a typographic cover
// whose color is derived from the title, so the same book always looks the same.
import type { BookCover } from '@shared/books/types';

export type CoverSize = 'S' | 'M' | 'L';

// default=false makes Open Library answer 404 instead of a blank 1×1 image, so the
// typographic fallback kicks in.
export function coverUri(cover: BookCover, size: CoverSize): string | null {
  if (!cover) return null;
  if (cover.kind === 'url') return cover.url;
  return `https://covers.openlibrary.org/b/id/${encodeURIComponent(cover.id)}-${size}.jpg?default=false`;
}

export function authorPhotoUri(photoId: string | null, size: CoverSize = 'M'): string | null {
  return photoId
    ? `https://covers.openlibrary.org/a/id/${encodeURIComponent(photoId)}-${size}.jpg?default=false`
    : null;
}

export function olCover(id: string | null | undefined): BookCover {
  return id ? { kind: 'openlibrary', id } : null;
}

// Cloth colors for typographic covers: deep, bookbinding tones that read with paper-colored
// type. Fixed across light and dark mode, because a cover is an object, not chrome.
export const CLOTH_COLORS = [
  '#8E2C24', // oxblood
  '#2E4B3C', // bottle green
  '#7A5A1E', // old gilt
  '#8A4A3B', // faded brick
  '#26384A', // ink blue
  '#4A3A52', // plum
  '#3F4A2E', // moss
  '#5A2E3A', // claret
] as const;

export const COVER_INK = '#F5EFE3';

// FNV-1a: tiny, stable across platforms, good enough to spread titles over a few colors.
export function hashString(value: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

export function clothColor(title: string): string {
  const key = title.trim().toLowerCase();
  return CLOTH_COLORS[hashString(key) % CLOTH_COLORS.length] as string;
}
