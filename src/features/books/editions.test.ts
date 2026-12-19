import { editionYear, sortEditions } from './editions';

const e = (id: string, published_date: string | null, cover_id: string | null = null) => ({
  id,
  published_date,
  cover_id,
});

describe('editions', () => {
  it('reads the year from free-form dates', () => {
    expect(editionYear(e('a', 'Sep 15, 2020'))).toBe(2020);
    expect(editionYear(e('a', '09.05.2022'))).toBe(2022);
    expect(editionYear(e('a', null))).toBeNull();
  });

  it('sorts newest first, undated last, covers first within a year', () => {
    const sorted = sortEditions([
      e('undated', null, '1'),
      e('old', '1999'),
      e('new-no-cover', '2021'),
      e('new-cover', 'March 2021', '2'),
    ]);
    expect(sorted.map((x) => x.id)).toEqual(['new-cover', 'new-no-cover', 'old', 'undated']);
  });
});
