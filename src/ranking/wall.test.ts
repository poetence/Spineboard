import { WALL_GAP, wallRows } from './wall';

const PHONE = 342; // a 390pt phone inside the page padding
const COLUMN = 512; // today's widest column

it('hangs two, three, four, then five to a row on a phone', () => {
  const rows = wallRows(20, PHONE);
  expect(rows.map((r) => r.length)).toEqual([2, 3, 4, 5, 5, 1]);
  expect(rows[0]![0]!).toBeGreaterThan(rows[4]![0]! * 3);
});

it('starts a desktop wall with four large covers', () => {
  const [top] = wallRows(20, 1200);
  expect(top).toHaveLength(4);
  expect(top![0]).toBeGreaterThan(300);
});

it('has nothing to hang without books or a width', () => {
  expect(wallRows(0, PHONE)).toEqual([]);
  expect(wallRows(5, 0)).toEqual([]);
});

describe.each([272, 312, PHONE, 382, COLUMN, 720, 1200])('at %i wide', (width) => {
  it.each([1, 2, 3, 5, 9, 12, 13, 50, 500])('%i books all hang, in order of size', (count) => {
    const rows = wallRows(count, width);
    const sizes = rows.flat();
    expect(sizes).toHaveLength(count);
    sizes.forEach((size, i) => {
      if (i > 0) expect(size).toBeLessThanOrEqual(sizes[i - 1]!);
      expect(size).toBeGreaterThanOrEqual(44);
    });
    rows.forEach((row, i) => {
      const used = row.reduce((sum, w) => sum + w, 0) + WALL_GAP * (row.length - 1);
      expect(used).toBeLessThanOrEqual(width);
      if (i < rows.length - 1) expect(used).toBeGreaterThan(width - row.length - 1);
    });
  });
});
