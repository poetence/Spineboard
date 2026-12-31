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

// Cloth colors for typographic covers: deep, bookbinding tones that read with pale type and sit
// well on both walls. Fixed across light and dark mode, because a cover is an object, not chrome.
export const CLOTH_COLORS = [
  '#8A1F4D', // berry
  '#5B3A8C', // violet
  '#2F4F7A', // ink blue
  '#1F5460', // teal
  '#7F3D22', // rust
  '#6A2A66', // plum
  '#2E4B3C', // bottle green
  '#6B2532', // claret
] as const;

export const COVER_INK = '#F7EEF4';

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
