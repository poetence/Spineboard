import { CLOTH_COLORS, authorPhotoUri, clothColor, coverUri, hashString, olCover } from './covers';

describe('coverUri', () => {
  it('builds Open Library cover URLs that 404 instead of returning a blank image', () => {
    expect(coverUri({ kind: 'openlibrary', id: '10226290' }, 'M')).toBe(
      'https://covers.openlibrary.org/b/id/10226290-M.jpg?default=false',
    );
  });

  it('passes provider thumbnails through and handles no cover', () => {
    expect(coverUri({ kind: 'url', url: 'https://x.test/c.jpg' }, 'L')).toBe(
      'https://x.test/c.jpg',
    );
    expect(coverUri(null, 'S')).toBeNull();
    expect(olCover(null)).toBeNull();
    expect(authorPhotoUri(null)).toBeNull();
    expect(authorPhotoUri('7284260', 'S')).toBe(
      'https://covers.openlibrary.org/a/id/7284260-S.jpg?default=false',
    );
  });
});

describe('clothColor', () => {
  it('is stable for the same title, ignoring case and outer spaces', () => {
    expect(clothColor('Piranesi')).toBe(clothColor('  piranesi '));
  });

  it('always picks one of the cloth colors and spreads titles across them', () => {
    const titles = Array.from({ length: 200 }, (_, i) => `Book number ${i}`);
    const used = new Set(titles.map(clothColor));
    used.forEach((c) => expect(CLOTH_COLORS).toContain(c));
    expect(used.size).toBe(CLOTH_COLORS.length);
  });

  it('hashes to unsigned 32-bit integers', () => {
    const h = hashString('a long title with ünïcode');
    expect(Number.isInteger(h)).toBe(true);
    expect(h).toBeGreaterThanOrEqual(0);
    expect(h).toBeLessThan(2 ** 32);
  });
});
